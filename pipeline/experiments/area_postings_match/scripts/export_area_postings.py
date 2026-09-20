#!/usr/bin/env python3
"""Area 에 매칭된 공고의 **제목**과 회사 채용 페이지 주소를 추려 커밋합니다.

``match_postings_to_areas.py`` 가 만든 ``json/{company_id}.json`` 에는
``matched_opening_ids`` 만 있고 제목이 없습니다. 게시본에 공고를 근거로 올리려면
제목이 필요한데, 원본(``data/work/job_postings/processed``)은 Git 에서 제외라
백필이 거기를 직접 읽으면 원본 없는 사람은 못 돌리고 결과도 사람마다 갈립니다.

그래서 두 단계로 나눕니다 — ``posting_counts.py`` 가 지켜 온 "커밋된 것만
읽는다" 를 그대로 따릅니다.

1. **이 스크립트** — 원본을 읽어 ``postings/{company_id}.json`` 을 커밋합니다.
   원본을 가진 사람만 돌립니다.
2. ``run_backfill_job_evidence.py`` — 커밋된 표만 읽고 게시본을 갱신합니다.
   원본 없이 누구나 돌리고 CI 에서도 재현됩니다.

**개별 공고 주소는 담지 않습니다.** 공고는 내려가는데 게시본은 정적이라,
permalink 를 박아 두면 링크만 남고 404 가 됩니다 (#210). 링크는 회사 채용
페이지 하나로 겁니다 — 그건 안 썩습니다.

실행 (실험 폴더에서)::

    python3 scripts/export_area_postings.py
    python3 scripts/export_area_postings.py --company "LG AI연구원"
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
EXPERIMENT_ROOT = SCRIPT_DIR.parent
REPO_ROOT = EXPERIMENT_ROOT.parents[2]

sys.path.insert(0, str(REPO_ROOT / "pipeline" / "experiments" / "job_postings_crawler"))

from common.paths import PROCESSED_DIR, RAW_DIR  # noqa: E402

MATCH_DIR = REPO_ROOT / "data" / "research" / "area_postings_match" / "json"
OUT_DIR = REPO_ROOT / "data" / "research" / "area_postings_match" / "postings"
CAREERS_URLS = EXPERIMENT_ROOT / "config" / "careers_urls.json"


def load_careers_urls() -> dict[str, str]:
    """``company_id`` → 채용 페이지 주소 (덮어쓰기 목록).

    ``_`` 로 시작하는 키는 주석입니다.
    """
    payload = json.loads(CAREERS_URLS.read_text(encoding="utf-8"))
    return {k: v for k, v in payload.items() if not k.startswith("_")}


def careers_url(company_id: str, raw: dict, overrides: dict[str, str]) -> str | None:
    """이 회사의 채용 페이지.

    기본값은 수집에 쓴 ``source_url`` 입니다. 그게 API 엔드포인트인 회사가
    셋 있어(line·megazone·naver) 사람이 열 수 없으므로 config 로 덮어씁니다.
    """
    if company_id in overrides:
        return overrides[company_id]
    source_url = raw.get("source_url")
    return source_url if isinstance(source_url, str) and source_url else None


def collected_at(raw: dict) -> str:
    """수집 날짜 ``YYYY-MM-DD``.

    화면이 "이 날 기준" 이라고 적는 데 씁니다 — 지금 그 공고가 열려 있다고
    말하지 않기 위해서입니다.
    """
    fetched = raw.get("fetched_at")
    return fetched[:10] if isinstance(fetched, str) and len(fetched) >= 10 else ""


def load_processed() -> dict[str, dict[str, dict]]:
    """``company_id → opening_id → 공고`` 맵.

    ``opening_id`` 를 문자열로 맞춥니다. 카카오는 ``"P-14324"`` 처럼 문자열이고
    네이버는 정수라, 맞춰 두지 않으면 회사마다 조인이 갈립니다.
    """
    postings: dict[str, dict[str, dict]] = {}
    for path in sorted(PROCESSED_DIR.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        # 회사에 따라 최상위가 목록이거나 ``postings`` 를 가진 dict 입니다.
        items = payload if isinstance(payload, list) else payload.get("postings") or []
        postings[path.stem] = {str(item.get("opening_id")): item for item in items}
    return postings


def matched_on_company_name_only(posting: dict, tokens: list[str]) -> bool:
    """이 공고가 **제목 앞 회사명 때문에만** 걸렸는가.

    매칭은 Area 이름 토큰이 공고 텍스트에 있는지로 붙습니다. 그런데 제목 앞에
    ``[메가존클라우드]`` 처럼 회사명을 다는 회사가 있고, 그 이름에 ``클라우드``
    같은 흔한 토큰이 들어 있으면 **모든 공고가 걸립니다.** 실제로 메가존은 한
    영역에 263건 중 143건이 걸렸는데, 접두사를 떼면 14건만 남습니다. 남은
    129건은 "총무 기획", "IR 담당자" 처럼 그 영역과 아무 상관이 없습니다.

    건수(``counts.job``)는 숫자라서 이 문제가 안 보이지만, 제목을 펼치면 그대로
    드러납니다. 그래서 제목을 올릴 때만이라도 걸러 냅니다.

    판정은 원래 매칭을 그대로 재현합니다 — 지금 커밋된 매칭 466건이
    ``title`` + ``occupations`` + ``jobs`` 로 100% 재현되는 것을 확인했습니다
    (``skills`` 계열 필드는 ``processed`` 에 없어 기여하지 않습니다). 다른 것은
    제목 앞 대괄호를 떼고 본다는 것뿐입니다.
    """
    title = posting.get("title") or ""
    stripped = title.split("]", 1)[-1] if title.startswith("[") else title
    haystack = " ".join(
        [stripped]
        + [x for x in (posting.get("occupations") or []) if x]
        + [x for x in (posting.get("jobs") or []) if x]
    )
    return not any(token in haystack for token in tokens)


def build_company(match: dict, pool: dict[str, dict]) -> dict | None:
    """회사 하나의 표를 만듭니다. 매칭된 공고가 없으면 ``None``."""
    company_id = match["company_id"]
    raw_path = RAW_DIR / f"{company_id}.json"
    raw = json.loads(raw_path.read_text(encoding="utf-8")) if raw_path.exists() else {}

    areas, total, dropped = [], 0, 0
    for area in match.get("areas", []):
        tokens = [t for t in (area.get("matched_name_tokens") or []) if isinstance(t, str)]
        picked = []
        for opening_id in area.get("matched_opening_ids") or []:
            posting = pool.get(str(opening_id))
            # 제목이 없으면 근거로 쓸 수 없습니다 — 화면에 보여 줄 것이 없습니다.
            if posting is None or not posting.get("title"):
                continue
            if tokens and matched_on_company_name_only(posting, tokens):
                dropped += 1
                continue
            picked.append(
                {
                    "opening_id": str(opening_id),
                    "title": posting["title"],
                    "open_date": posting.get("open_date"),
                }
            )
        picked.sort(key=lambda item: item["opening_id"])
        total += len(picked)
        # 공고가 없는 영역도 담습니다. 백필이 "표에 없다"(아직 안 뽑음) 와
        # "표에 있는데 비었다"(뽑았는데 없음) 를 구분해, 뒤엣것은 옛 근거를
        # 지웁니다.
        areas.append({"area_id": area["area_id"], "postings": picked})

    if total == 0:
        return None
    if dropped:
        print(f"  ({company_id}: 회사명 접두사로만 걸린 {dropped}건 제외)")
    return {
        "company": match["company"],
        "company_id": company_id,
        "careers_url": careers_url(company_id, raw, load_careers_urls()),
        "collected_at": collected_at(raw),
        "areas": areas,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--company", help="회사 한국어 이름. 없으면 전부.")
    args = parser.parse_args()

    if not PROCESSED_DIR.is_dir():
        print(f"공고 원본이 없습니다: {PROCESSED_DIR}", file=sys.stderr)
        return 1

    postings = load_processed()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    written = total = 0
    missing_url: list[str] = []
    for path in sorted(MATCH_DIR.glob("*.json")):
        match = json.loads(path.read_text(encoding="utf-8"))
        # ``index.json`` 은 회사 파일이 아니라 목록입니다 — ``company`` 가 없어
        # 여기서 걸러집니다.
        if not match.get("company"):
            continue
        if args.company and match["company"] != args.company:
            continue

        payload = build_company(match, postings.get(match["company_id"], {}))
        if payload is None:
            continue
        if not payload["careers_url"]:
            # 링크 없이 제목만 올리면 "확인할 길이 없다" 가 그대로 남습니다.
            missing_url.append(payload["company_id"])
            continue

        count = sum(len(area["postings"]) for area in payload["areas"])
        (OUT_DIR / f"{payload['company_id']}.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        written += 1
        total += count
        print(f"{payload['company']} ({payload['company_id']}): 공고 {count}건 → {payload['careers_url']}")

    print(f"\n회사 {written}곳, 공고 {total}건 → {OUT_DIR.relative_to(REPO_ROOT)}")
    if missing_url:
        print(f"채용 페이지 주소 없음(건너뜀): {', '.join(missing_url)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
