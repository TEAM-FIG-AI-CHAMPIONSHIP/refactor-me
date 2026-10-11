"""게시본 근거 740건의 URL이 지금도 열리는지 확인한다 (#241, "404 제외").

#240/#241 완료 기준 — "404 링크는 근거에서 뺀다". 지금까지는 요약↔원문
근거(grounding)만 봤고, evidence의 URL 자체가 살아있는지는 확인한 적이
없다. 이 스크립트는 `data/published`의 고유 글 740건 전부에 요청을
보내 상태를 기록한다.

판정:
  alive   — 200대 응답
  gone    — 404 · 410 (링크 자체가 없어진 것 — #243의 A 레코드가 쓰는
            이름과 맞춘다)
  blocked — 403 · 429 (차단, 죽은 것과는 다름 — 사람이 열면 될 수 있음)
  error   — 그 외 상태 코드 또는 요청 실패(타임아웃 등)

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_dead_links.py
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_dead_links.py --limit 20  # 시험
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import requests

PROJECT_ROOT = Path(__file__).resolve().parents[4]
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
OUTPUT_FILE = (
    PROJECT_ROOT
    / "data"
    / "research"
    / "tech_blog_engineering_focus_29"
    / "dead_link_check.json"
)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
    )
}

TIMEOUT = 15
REQUEST_DELAY = 0.3  # #39: 빠르게 순회하면 Cloudflare가 IP 단위로 일시 차단한 전례가 있다


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def collect_unique_evidence() -> dict[str, dict]:
    """``data/published`` 전체에서 고유 블로그 evidence를 ``article_id → {url, title, companies}``로 모은다."""
    unique: dict[str, dict] = {}
    for combo_path in sorted(PUBLISHED_DIR.glob("*/*.json")):
        if combo_path.name == "index.json":
            continue
        published = load_json(combo_path)
        combo = f"{combo_path.parent.name}/{combo_path.stem}"
        for ev in published["evidence"]:
            if ev.get("source") != "blog":
                continue
            article_id = ev["id"].removeprefix("ev-")
            if article_id not in unique:
                unique[article_id] = {"url": ev["url"], "title": ev.get("title", ""), "combos": []}
            unique[article_id]["combos"].append(combo)
    return unique


def check_url(session: requests.Session, url: str) -> dict:
    try:
        response = session.get(url, timeout=TIMEOUT, allow_redirects=True)
    except requests.RequestException as exc:
        return {"status": "error", "http_status": None, "error": type(exc).__name__}
    finally:
        time.sleep(REQUEST_DELAY)

    if response.status_code in (404, 410):
        return {"status": "gone", "http_status": response.status_code}
    if response.status_code in (403, 429):
        return {"status": "blocked", "http_status": response.status_code}
    if response.ok:
        return {"status": "alive", "http_status": response.status_code}
    return {"status": "error", "http_status": response.status_code}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=None, help="시험용 — 앞에서 N건만 확인")
    args = parser.parse_args()

    unique = collect_unique_evidence()
    article_ids = sorted(unique.keys())
    if args.limit:
        article_ids = article_ids[: args.limit]

    print(f"고유 URL: {len(article_ids)}건")

    session = requests.Session()
    session.headers.update(HEADERS)

    results = {}
    counts = {"alive": 0, "gone": 0, "blocked": 0, "error": 0}

    for i, article_id in enumerate(article_ids, start=1):
        entry = unique[article_id]
        result = check_url(session, entry["url"])
        results[article_id] = {**entry, **result}
        counts[result["status"]] += 1

        if i % 50 == 0 or i == len(article_ids):
            print(f"  {i}/{len(article_ids)} 확인 — alive {counts['alive']} · gone {counts['gone']} · blocked {counts['blocked']} · error {counts['error']}")

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print()
    print("=" * 60)
    print("완료 —", OUTPUT_FILE)
    print(f"alive {counts['alive']} · gone {counts['gone']} · blocked {counts['blocked']} · error {counts['error']}")

    if counts["gone"]:
        print()
        print(f"gone(404·410) {counts['gone']}건:")
        for article_id, r in results.items():
            if r["status"] == "gone":
                print(f"  [{r['combos']}] {article_id}: {r['url']}")


if __name__ == "__main__":
    main()
