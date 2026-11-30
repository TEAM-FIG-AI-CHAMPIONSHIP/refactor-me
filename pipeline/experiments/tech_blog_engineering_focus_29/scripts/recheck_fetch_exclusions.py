"""원문 확보 실패로 제외했던 글을 지금 본문 추출로 다시 받아 원문 대조를 돌린다 (#359).

`content_fetch_exclusions.json` 의 글은 받기는 했지만 본문이 아니라(위젯 · 네비게이션)
원문 대조(#241)에서 `no_original` 로 빠졌다. 18건 가운데 컴투스 17건은 "관련글" 영역이,
네이버 1건은 Next.js 페이지 데이터에만 있는 본문이 원인이었고, 둘 다 #357 에서
`extract_article_text` 로 고쳤다.

`validate_published_evidence.py` 는 33곳 원문이 모두 로컬에 있어야 돈다. 이 스크립트는
제외 목록의 글만 다시 받아, 같은 판정(`is_grounded` · `grounding_score`)으로 대조한다.

- 되찾은 글: `grounding_check.json` 의 그 글 판정을 바꾸고, 제외 목록에서 `recovered` 로 옮긴다
- 받은 본문은 `data/work/.../manual_content/{회사}.json` 에 합친다(Git 제외). 나중에 전체를
  다시 돌릴 때 같은 본문을 쓰게
- 다시 받아도 본문이 아니면 제외 목록에 그대로 둔다

예전에 원문을 받아 둔 사람은 캐시에 위젯 본문이 남아 있다. `--refresh-cache` 로 되찾은 글만
다시 받아 캐시를 바꾼다. 남은 채로 `validate_published_evidence.py` 를 돌리면 멈춘다(#359 리뷰).

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/recheck_fetch_exclusions.py --dry-run
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/recheck_fetch_exclusions.py
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/recheck_fetch_exclusions.py --refresh-cache
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import date
from pathlib import Path

import requests

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))
from fetch_article_content import (  # noqa: E402
    HEADERS,
    MIN_LEN,
    REQUEST_DELAY,
    TIMEOUT,
    extract_article_text,
)

from career_compass_pipeline.grounding import grounding_score, is_grounded  # noqa: E402

PROJECT_ROOT = Path(__file__).resolve().parents[4]
RESEARCH = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
EXCLUSIONS_FILE = RESEARCH / "content_fetch_exclusions.json"
GROUNDING_CHECK_FILE = RESEARCH / "grounding_check.json"
ENGFOCUS_DIR = RESEARCH / "engineering_focus"
CONTENT_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"


def safe_filename(name: str) -> str:
    return name.replace("/", "_").replace(" ", "_")


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def fetch(session: requests.Session, url: str) -> tuple[str, str | None, str | None]:
    """``(본문, 보정 출처, 실패 이유)``. 실패면 본문은 빈 문자열."""
    try:
        response = session.get(url, timeout=TIMEOUT)
    except requests.RequestException as exc:
        return "", None, type(exc).__name__
    finally:
        time.sleep(REQUEST_DELAY)
    if not response.ok:
        return "", None, f"HTTP {response.status_code}"
    if "charset" not in (response.headers.get("Content-Type") or "").lower():
        response.encoding = response.apparent_encoding
    content, source = extract_article_text(response.text)
    if len(content) < MIN_LEN:
        return "", source, "본문 추출 실패 또는 너무 짧음"
    return content, source, None


def judge(focus: str | None, content: str) -> dict:
    """`validate_published_evidence.validate_combo` 와 같은 판정."""
    if not focus:
        return {"status": "unknown", "reason": "no_focus", "score": None}
    grounded = is_grounded(focus, content)
    if grounded is None:
        return {"status": "unknown", "reason": "non_korean", "score": None}
    score = round(grounding_score(focus, content), 4)
    if grounded:
        return {"status": "pass", "reason": None, "score": score}
    return {"status": "fail", "reason": "below_threshold", "score": score}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="결과만 보이고 파일은 쓰지 않는다")
    parser.add_argument(
        "--refresh-cache",
        action="store_true",
        help="되찾은 글을 다시 받아 내 원문 캐시만 바꾼다(예전에 원문을 받아 둔 사람용)",
    )
    args = parser.parse_args()

    exclusions = load_json(EXCLUSIONS_FILE)
    grounding = load_json(GROUNDING_CHECK_FILE)
    session = requests.Session()
    session.headers.update(HEADERS)

    if args.refresh_cache:
        refresh_cache(session, exclusions)
        return

    focus_cache: dict[str, dict[str, str]] = {}
    still_excluded, recovered, new_content = [], [], {}
    hashes: dict[str, str] = {}

    for entry in exclusions["excluded"]:
        company, article_id = entry["company"], entry["article_id"]
        content, source, error = fetch(session, entry["url"])
        if company not in focus_cache:
            path = ENGFOCUS_DIR / f"{safe_filename(company)}.json"
            focus_cache[company] = (
                {it["article_id"]: it["engineering_focus"] for it in load_json(path)} if path.exists() else {}
            )

        # 다시 받아도 글끼리 내용이 같으면 아직 위젯이다(처음 제외한 방법과 같은 기준)
        duplicate_of = hashes.get(content) if content else None
        if error or duplicate_of:
            still_excluded.append(entry)
            print(f"그대로 제외  {company} {article_id} {error or f'같은 내용: {duplicate_of}'}")
            continue
        hashes[content] = article_id

        result = judge(focus_cache[company].get(article_id), content)
        before = grounding.get(article_id)
        recovered.append(
            {
                **entry,
                "recovered_at": date.today().isoformat(),
                "content_source": source,
                "content_length": len(content),
                "grounding_before": before,
                "grounding_after": result,
            }
        )
        if entry.get("in_published_740") or article_id in grounding:
            grounding[article_id] = result
        new_content.setdefault(company, {})[article_id] = content
        print(
            f"되찾음      {company} {article_id} {len(content):6d}자 ({source or '보정 없음'}) "
            f"{before and before['status']} → {result['status']} {result['score']}"
        )

    print(f"\n되찾음 {len(recovered)} · 그대로 제외 {len(still_excluded)}")
    if args.dry_run:
        return

    exclusions["excluded"] = still_excluded
    exclusions["excluded_count"] = len(still_excluded)
    exclusions["excluded_in_published_740_count"] = sum(1 for e in still_excluded if e.get("in_published_740"))
    exclusions["recovered"] = exclusions.get("recovered", []) + recovered
    write_json(EXCLUSIONS_FILE, exclusions)
    write_json(GROUNDING_CHECK_FILE, grounding)

    merge_into_cache(new_content)
    print("완료:", EXCLUSIONS_FILE.relative_to(PROJECT_ROOT), GROUNDING_CHECK_FILE.relative_to(PROJECT_ROOT))


def merge_into_cache(new_content: dict[str, dict[str, str]]) -> None:
    """받은 본문을 회사별 원문 캐시(`data/work`, Git 제외)에 합친다."""
    for company, items in new_content.items():
        path = CONTENT_DIR / f"{safe_filename(company)}.json"
        merged = {it["article_id"]: it["content"] for it in load_json(path)} if path.exists() else {}
        merged.update(items)
        write_json(path, [{"article_id": aid, "content": text} for aid, text in merged.items()])


def refresh_cache(session: requests.Session, exclusions: dict) -> None:
    """되찾은 글(`recovered`)을 다시 받아 내 원문 캐시만 바꾼다(#359 리뷰).

    원문 캐시는 사람마다 따로라, 되찾은 글의 새 본문은 이 스크립트를 처음 돌린 컴퓨터에만
    있다. 예전에 원문을 받아 둔 사람은 이것을 한 번 돌려야 캐시의 위젯 본문이 바뀐다.
    판정 파일(`grounding_check.json`)과 제외 목록은 건드리지 않는다.

    한 건이라도 못 받으면 오류로 끝낸다. 못 받은 글에는 위젯 본문이 남는데, 혼자 남은 위젯은
    거의 같은 짝이 없어 `validate_published_evidence.py` 의 막는 장치가 잡지 못한다(#360 리뷰).
    받은 글은 그대로 캐시에 합치므로, 다시 돌리면 못 받은 글만 새로 받으면 된다.
    """
    new_content: dict[str, dict[str, str]] = {}
    failed: list[str] = []
    for entry in exclusions.get("recovered", []):
        content, source, error = fetch(session, entry["url"])
        if error:
            failed.append(f"{entry['company']} {entry['article_id']} ({error})")
            print(f"못 받음  {entry['company']} {entry['article_id']} {error}")
            continue
        new_content.setdefault(entry["company"], {})[entry["article_id"]] = content
        print(f"받음    {entry['company']} {entry['article_id']} {len(content):6d}자 ({source or '보정 없음'})")
    merge_into_cache(new_content)
    print(f"\n캐시를 바꾼 글 {sum(len(v) for v in new_content.values())}건 → {CONTENT_DIR.relative_to(PROJECT_ROOT)}")
    if failed:
        raise SystemExit(
            f"못 받은 글 {len(failed)}건: {', '.join(failed)}. 이 글들은 캐시에 예전 본문이 남아 있습니다 — "
            "`--refresh-cache` 를 다시 돌려 주세요. 다 받기 전에는 원문 대조를 돌리지 마세요."
        )


if __name__ == "__main__":
    main()
