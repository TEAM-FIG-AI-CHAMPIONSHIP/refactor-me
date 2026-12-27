"""⑦ 12개월 지난 근거를 영역 파일에서 뺀다 (#274 B).

`check_freshness.py`는 측정만 하고 영역 파일을 고치지 않는다(meteorqz6
리뷰, #274) — 이 스크립트가 실제로 뺀다. "오늘 기준"(#240 완료 기준 문장
그대로) 12개월이 지난 근거만 뺀다 — window 기준은 수집 규칙 검사용이라
여기서는 안 본다.

날짜는 freshness_check.json 에 적힌 게시일(date)로 실행하는 날(--as-of, 기본 오늘)과
견준다. 그 파일의 status 는 기록한 날(10/10) 기준 판정이라, status 를 읽으면 10/10 에
이미 지났던 근거만 빠진다(첫 갱신 12/23 에 27건만 빠지고 114건이 남았다, #341).
12개월은 ⑥ 게시 기간과 같은 365일이다. 날짜를 모르는 근거는 남긴다.
갱신 루프가 새로 붙인 근거는 이 파일에 없어 빠지지 않는다 — 날짜를 남기는 일은 후속.

⑤(제안 재생성) 앞에 돌려야 한다 — 빠진 근거를 인용한 제안이 남아있는
채로 ⑤를 돌리면 없는 근거를 인용하게 된다(ehlung 리뷰, #274).

steps.json(run_refresh_loop.py)의 ⑦ 칸이 부르는 명령이다.

사용법(직접 돌릴 때):
  python pipeline/experiments/refresh_loop/scripts/remove_stale_evidence.py \
      --loop-dir data/research/refresh_loop/dev --company "kt cloud" --areas-file group5_areas.json
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EVIDENCE_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def published_roles(company: str) -> set[str]:
    index = load_json(PUBLISHED_DIR / "index.json")
    for entry in index["companies"]:
        if entry["name"] == company:
            return {job["slug"] for job in entry["jobs"]}
    return set()


def find_company(areas_doc: list[dict], company: str) -> dict:
    for entry in areas_doc:
        if entry["company"] == company:
            return entry
    raise SystemExit(f"{company}를 찾을 수 없습니다 (areas 파일 확인)")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--loop-dir", default=os.getenv("REFRESH_LOOP_DIR"), help="affected.json을 남길 폴더 (기본: REFRESH_LOOP_DIR)"
    )
    parser.add_argument("--company", default=os.getenv("REFRESH_COMPANY"), help="기본: REFRESH_COMPANY")
    parser.add_argument("--areas-file", required=True)
    parser.add_argument("--as-of", help="이 날짜 기준으로 12개월을 센다 (YYYY-MM-DD, 기본 오늘)")
    args = parser.parse_args()

    if not args.loop_dir or not args.company:
        raise SystemExit("--loop-dir · --company 가 필요합니다 (또는 REFRESH_LOOP_DIR · REFRESH_COMPANY).")

    loop_dir = PROJECT_ROOT / args.loop_dir
    freshness = load_json(EVIDENCE_DIR / "freshness_check.json")["results"]
    areas_path = EVIDENCE_DIR / args.areas_file
    areas_doc = load_json(areas_path)
    company_entry = find_company(areas_doc, args.company)
    valid_roles = published_roles(args.company)
    as_of = dt.date.fromisoformat(args.as_of) if args.as_of else dt.date.today()
    cutoff = as_of - dt.timedelta(days=365)

    removed_total = 0
    affected: dict[tuple[str, str], set[str]] = {}

    for area in company_entry["areas"]:
        evidence = area.get("evidence", [])
        kept, removed = [], []
        for ev in evidence:
            date = (freshness.get(ev["article_id"]) or {}).get("date")
            stale = bool(date) and dt.date.fromisoformat(date[:10]) < cutoff
            (removed if stale else kept).append(ev)
        if not removed:
            continue

        area["evidence"] = kept
        removed_total += len(removed)
        print(f"  {area['id']} {area['area_name']}: {len(removed)}건 뺌")
        for ev in removed:
            print(f"    - {ev['article_id']} {ev['title']}")
            for role in ev.get("roles", []):
                if role in valid_roles:
                    affected.setdefault((args.company, role), set()).add("stale_removed")

    step_report_path = os.getenv("REFRESH_STEP_REPORT")

    if removed_total == 0:
        print(f"뺄 근거가 없습니다 ({args.company}, 오늘 기준 12개월 안)")
        if step_report_path:
            save_json(
                Path(step_report_path),
                {"counts": {"removed": 0}, "tokens": {"input": 0, "output": 0, "cache_read": 0}, "human_touches": 0, "note": ""},
            )
        return

    company_entry["article_count"] = max(0, company_entry.get("article_count", 0) - removed_total)
    save_json(areas_path, areas_doc)

    affected_path = loop_dir / "affected.json"
    existing = load_json(affected_path) if affected_path.exists() else []
    merged: dict[tuple[str, str], set[str]] = {(e["company"], e["role"]): set(e["reasons"]) for e in existing}
    for key, reasons in affected.items():
        merged.setdefault(key, set()).update(reasons)
    save_json(
        affected_path,
        [{"company": c, "role": r, "reasons": sorted(reasons)} for (c, r), reasons in sorted(merged.items())],
    )

    if step_report_path:
        save_json(
            Path(step_report_path),
            {
                "counts": {"removed": removed_total},
                "tokens": {"input": 0, "output": 0, "cache_read": 0},
                "human_touches": 0,
                "note": "",
            },
        )

    print()
    print(f"총 {removed_total}건 뺌")
    print(f"영역 파일 갱신: {areas_path}")
    print(f"영향받은 조합: {affected_path}")


if __name__ == "__main__":
    main()
