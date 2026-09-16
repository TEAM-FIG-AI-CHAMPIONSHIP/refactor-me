#!/usr/bin/env python3
"""로컬에만 남아있는 engineering_focus를 커밋된 Area 결과에 백필한다.

data/research/tech_blog_engineering_focus_29/group{n}_areas.json 같은 최종
Area 결과의 evidence에는 article_id/title/url/similarity/roles만 있고
engineering_focus가 없다. engineering_focus는 사람마다 로컬 data/work/
밑에만 남아있어서(gitignore) 팀원 로컬 상태가 서로 달라지는 문제가 있다.

이 스크립트는 실행하는 사람이 가진 소스에서 article_id ->
engineering_focus를 모아 커밋 파일에 채워 넣는다. 채운 뒤 그 결과를 다시
커밋하면, 이후로는 누구든 data/research/ 파일 하나만 pull 받아도 된다.

소스 세 종류를 우선순위 순서로 찾아서 합친다:
  1. data/research/tech_blog_engineering_focus_29/engineering_focus/*.json
     (export_engineering_focus.py로 뽑아서 커밋한 회사별 파일 — 가장 우선.
     이게 있으면 로컬 data/work/ 상태와 무관하게 누구든 동일한 결과를 얻는다)
  2. data/work/tech_blog_engineering_focus_29/articles.json
     (API 경로: extract_engineering_focus.py / import_manual_focus_responses.py
     결과, 회사 구분 없이 전체 — 로컬에만 있음)
  3. data/work/tech_blog_engineering_focus_29/manual_area_pipeline/*/*/membership.json
     (manual_area_pipeline.py import-merge 결과, 회사별 폴더 — 로컬에만 있음)

이미 engineering_focus가 있는 evidence는 건너뛴다 (재실행해도 안전).
세 소스 어디에도 없는 회사는 채우지 못하고 missing으로 보고한다 —
export_engineering_focus.py를 그 회사 데이터가 있는 사람 로컬에서 먼저
실행해서 커밋해야 한다.

사용:
  python3 backfill_engineering_focus.py \
      ../../../data/research/tech_blog_engineering_focus_29/group3_areas.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPTS_DIR.parents[3]

WORK_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29"

FLAT_ARTICLES_FILE = WORK_DIR / "articles.json"
MANUAL_PIPELINE_DIR = WORK_DIR / "manual_area_pipeline"

EXPORTED_FOCUS_DIR = (
    PROJECT_ROOT
    / "data"
    / "research"
    / "tech_blog_engineering_focus_29"
    / "engineering_focus"
)


def load_json(path: Path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def load_companies(path: Path) -> tuple[list[dict], bool]:
    """회사 배열 또는 회사 단건 JSON을 읽는다. (companies, was_single) 반환."""
    data = load_json(path)

    if isinstance(data, dict) and "areas" in data:
        return [data], True
    if isinstance(data, list):
        return data, False

    raise ValueError(f"회사 객체 또는 회사 배열 JSON이어야 함: {path}")


def build_focus_lookup() -> dict[str, str]:
    """모든 소스에서 article_id -> engineering_focus를 모은다.

    커밋된 engineering_focus/*.json을 최우선으로 쓰고, 로컬에만 있는
    소스는 거기 없는 article_id를 보충하는 용도로만 쓴다.
    """
    lookup: dict[str, str] = {}

    if EXPORTED_FOCUS_DIR.exists():
        for company_file in EXPORTED_FOCUS_DIR.glob("*.json"):
            for record in load_json(company_file):
                focus = record.get("engineering_focus")
                if focus:
                    lookup[record["article_id"]] = focus

    if FLAT_ARTICLES_FILE.exists():
        for article in load_json(FLAT_ARTICLES_FILE):
            focus = article.get("engineering_focus")
            if focus:
                lookup.setdefault(article["article_id"], focus)

    if MANUAL_PIPELINE_DIR.exists():
        for membership_file in MANUAL_PIPELINE_DIR.glob("*/*/membership.json"):
            for row in load_json(membership_file):
                focus = row.get("engineering_focus")
                if focus:
                    lookup.setdefault(row["article_id"], focus)

    return lookup


def backfill(companies: list[dict], lookup: dict[str, str]) -> dict:
    filled = 0
    already = 0
    missing_by_company: dict[str, int] = {}

    for company in companies:
        for area in company.get("areas") or []:
            for ev in area.get("evidence") or []:
                if ev.get("engineering_focus"):
                    already += 1
                    continue

                focus = lookup.get(ev.get("article_id"))

                if focus:
                    ev["engineering_focus"] = focus
                    filled += 1
                else:
                    name = company.get("company", "?")
                    missing_by_company[name] = (
                        missing_by_company.get(name, 0) + 1
                    )

    return {
        "filled": filled,
        "already": already,
        "missing_by_company": missing_by_company,
    }


def print_report(report: dict) -> None:
    print()
    print("=" * 60)
    print("ENGINEERING_FOCUS 백필 결과")
    print("=" * 60)

    print("새로 채움:", report["filled"])
    print("이미 있었음:", report["already"])

    missing = report["missing_by_company"]
    missing_total = sum(missing.values())

    if not missing_total:
        print("빠진 evidence 없음 (전부 채워짐)")
        return

    print(f"로컬에 없어서 못 채움: {missing_total}건")

    for company, count in sorted(
        missing.items(), key=lambda item: -item[1]
    ):
        print(f"  - {company}: {count}건 (이 회사를 처리한 사람이 백필 필요)")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="로컬 engineering_focus를 커밋된 Area JSON에 백필"
    )
    parser.add_argument(
        "area_json",
        type=Path,
        help="백필할 group{n}_areas.json (또는 회사 배열/단건 JSON)",
    )
    parser.add_argument(
        "-o", "--output",
        type=Path,
        help="저장 경로 (기본: 입력 파일에 덮어쓰기)",
    )
    args = parser.parse_args()

    companies, was_single = load_companies(args.area_json)

    lookup = build_focus_lookup()

    if not lookup:
        raise SystemExit(
            "engineering_focus 소스를 하나도 못 찾았습니다. "
            f"{EXPORTED_FOCUS_DIR}, {FLAT_ARTICLES_FILE}, "
            f"{MANUAL_PIPELINE_DIR}/*/*/membership.json 중 "
            "하나라도 있는 곳에서 실행하세요."
        )

    report = backfill(companies, lookup)
    print_report(report)

    output_path = args.output or args.area_json
    save_json(output_path, companies[0] if was_single else companies)

    print()
    print("저장:", output_path)


if __name__ == "__main__":
    main()
