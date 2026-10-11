"""⑦ 12개월 지난 근거를 영역 파일에서 뺀다 (#274 B).

`check_freshness.py`는 측정만 하고 영역 파일을 고치지 않는다(meteorqz6
리뷰, #274) — 이 스크립트가 실제로 뺀다. "오늘 기준"(`status`, #240
완료 기준 문장 그대로) 12개월이 지난 근거만 뺀다 — window 기준은 수집
규칙 검사용이라 여기서는 안 본다.

⑤(제안 재생성) 앞에 돌려야 한다 — 빠진 근거를 인용한 제안이 남아있는
채로 ⑤를 돌리면 없는 근거를 인용하게 된다(ehlung 리뷰, #274).

사용법:
  python pipeline/experiments/refresh_loop/scripts/remove_stale_evidence.py \
      --run-id final-1010 --company "kt cloud" --areas-file group5_areas.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EVIDENCE_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
OUT_DIR = PROJECT_ROOT / "data" / "research" / "refresh_loop"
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
    parser.add_argument("--run-id", required=True, help="affected.json을 남길 실행 ID")
    parser.add_argument("--company", required=True)
    parser.add_argument("--areas-file", required=True)
    args = parser.parse_args()

    freshness = load_json(EVIDENCE_DIR / "freshness_check.json")["results"]
    areas_path = EVIDENCE_DIR / args.areas_file
    areas_doc = load_json(areas_path)
    company_entry = find_company(areas_doc, args.company)
    valid_roles = published_roles(args.company)

    removed_total = 0
    affected: dict[tuple[str, str], set[str]] = {}

    for area in company_entry["areas"]:
        evidence = area.get("evidence", [])
        kept, removed = [], []
        for ev in evidence:
            status = freshness.get(ev["article_id"], {}).get("status")
            (removed if status == "fail" else kept).append(ev)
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

    if removed_total == 0:
        print(f"뺄 근거가 없습니다 ({args.company}, 오늘 기준 12개월 안)")
        return

    company_entry["article_count"] = max(0, company_entry.get("article_count", 0) - removed_total)
    save_json(areas_path, areas_doc)

    affected_path = OUT_DIR / args.run_id / "affected.json"
    existing = load_json(affected_path) if affected_path.exists() else []
    merged: dict[tuple[str, str], set[str]] = {(e["company"], e["role"]): set(e["reasons"]) for e in existing}
    for key, reasons in affected.items():
        merged.setdefault(key, set()).update(reasons)
    save_json(
        affected_path,
        [{"company": c, "role": r, "reasons": sorted(reasons)} for (c, r), reasons in sorted(merged.items())],
    )

    print()
    print(f"총 {removed_total}건 뺌")
    print(f"영역 파일 갱신: {areas_path}")
    print(f"영향받은 조합: {affected_path}")


if __name__ == "__main__":
    main()
