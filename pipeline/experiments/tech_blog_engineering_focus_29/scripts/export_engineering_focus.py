#!/usr/bin/env python3
"""로컬에 흩어진 engineering_focus를 회사별 파일로 모아 커밋용으로 뽑는다.

engineering_focus는 사람마다 로컬 data/work/ 밑 서로 다른 곳에 남아있다
(API 경로 articles.json, 수동 응답 by_company/*.json, manual_area_pipeline의
membership.json). 이 스크립트는 그 세 곳을 전부 훑어서 회사별로 묶은 뒤,
article_id + engineering_focus만 남긴 작은 파일을 회사당 하나씩
data/research/tech_blog_engineering_focus_29/engineering_focus/ 에 만든다.

본문은 안 들어가고 한 문장짜리 engineering_focus만 들어가므로 이 폴더는
커밋해도 된다 (본문 전체 비커밋 원칙과 무관). 여기 커밋한 파일들이
backfill_engineering_focus.py의 세 번째 소스가 된다 — 그러면 이후로는
누구 로컬에 뭐가 있는지와 무관하게 이 폴더만 봐도 된다.

사용:
  python3 export_engineering_focus.py
  python3 export_engineering_focus.py --company 카카오 --company 쏘카
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPTS_DIR.parents[3]

WORK_DIR = (
    PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29"
)

FLAT_ARTICLES_FILE = WORK_DIR / "articles.json"
BY_COMPANY_DIR = WORK_DIR / "by_company"
MANUAL_PIPELINE_DIR = WORK_DIR / "manual_area_pipeline"

OUTPUT_DIR = (
    PROJECT_ROOT
    / "data"
    / "research"
    / "tech_blog_engineering_focus_29"
    / "engineering_focus"
)


def safe_filename(name: str) -> str:
    return name.replace("/", "_").replace(" ", "_")


def load_json(path: Path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


class CompanyBucket:
    def __init__(self, display_name: str):
        self.display_name = display_name
        self.records: dict[str, str] = {}

    def add(self, article_id: str, focus: str) -> None:
        if article_id and focus:
            self.records.setdefault(article_id, focus)


def add_from_named_articles(
    buckets: dict[str, CompanyBucket], articles: list[dict]
) -> None:
    """company 필드가 있는 article 목록(articles.json / by_company/*.json)."""
    for article in articles:
        company = article.get("company")
        article_id = article.get("article_id")
        focus = article.get("engineering_focus")

        if not company or not article_id or not focus:
            continue

        key = safe_filename(company)
        bucket = buckets.setdefault(key, CompanyBucket(company))
        bucket.add(article_id, focus)


def add_from_manual_pipeline(buckets: dict[str, CompanyBucket]) -> None:
    """manual_area_pipeline/<suffix>/<company>/membership.json.

    membership 행에는 company 필드가 없어서 폴더 이름(이미 safe_filename
    형태)을 키로 쓴다. 같은 회사가 다른 소스에 이미 있으면 거기 합류하고,
    없으면 폴더 이름을 표시 이름으로 임시 사용한다.
    """
    if not MANUAL_PIPELINE_DIR.exists():
        return

    for membership_file in MANUAL_PIPELINE_DIR.glob("*/*/membership.json"):
        key = membership_file.parent.name

        bucket = buckets.setdefault(key, CompanyBucket(key))

        for row in load_json(membership_file):
            bucket.add(row.get("article_id"), row.get("engineering_focus"))


def collect_buckets() -> dict[str, CompanyBucket]:
    buckets: dict[str, CompanyBucket] = {}

    if FLAT_ARTICLES_FILE.exists():
        add_from_named_articles(buckets, load_json(FLAT_ARTICLES_FILE))

    if BY_COMPANY_DIR.exists():
        for company_file in BY_COMPANY_DIR.glob("*.json"):
            add_from_named_articles(buckets, load_json(company_file))

    add_from_manual_pipeline(buckets)

    return buckets


def main() -> None:
    parser = argparse.ArgumentParser(
        description=(
            "로컬에 흩어진 engineering_focus를 회사별 파일로 모아 "
            "data/research/.../engineering_focus/ 에 내보낸다"
        )
    )
    parser.add_argument(
        "--company",
        action="append",
        default=None,
        help="이 회사만 내보내기 (반복 지정 가능, 기본: 전부)",
    )
    args = parser.parse_args()

    buckets = collect_buckets()

    if not buckets:
        raise SystemExit(
            "로컬에서 engineering_focus 소스를 하나도 못 찾았습니다. "
            f"{FLAT_ARTICLES_FILE}, {BY_COMPANY_DIR}/*.json, "
            f"{MANUAL_PIPELINE_DIR}/*/*/membership.json 중 "
            "하나라도 있는 사람 로컬에서 실행하세요."
        )

    wanted_keys = (
        {safe_filename(name) for name in args.company}
        if args.company
        else None
    )

    print()
    print("=" * 60)
    print("ENGINEERING_FOCUS 내보내기")
    print("=" * 60)

    exported = 0

    for key in sorted(buckets):
        if wanted_keys is not None and key not in wanted_keys:
            continue

        bucket = buckets[key]

        records = [
            {"article_id": article_id, "engineering_focus": focus}
            for article_id, focus in sorted(bucket.records.items())
        ]

        if not records:
            continue

        output_path = OUTPUT_DIR / f"{key}.json"
        save_json(output_path, records)

        print(f"{bucket.display_name}: {len(records)}건 -> {output_path}")

        exported += 1

    if wanted_keys is not None and exported < len(wanted_keys):
        found_keys = {
            key for key in buckets if wanted_keys and key in wanted_keys
        }
        missing = wanted_keys - found_keys

        if missing:
            print()
            print("로컬에서 못 찾은 회사:", ", ".join(sorted(missing)))

    print()
    print(f"회사 {exported}곳 내보냄 ->", OUTPUT_DIR)
    print()
    print(
        "이제 이 폴더를 git add해서 커밋하세요 — "
        "다른 사람은 pull만 받으면 됩니다."
    )


if __name__ == "__main__":
    main()
