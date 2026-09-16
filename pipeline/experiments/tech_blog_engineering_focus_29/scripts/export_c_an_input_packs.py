"""C안 회사×직무 입력 팩을 data/work 에 쓴다 (gitignore, 커밋하지 않음).

사용법 (저장소 루트):

  PYTHONPATH=pipeline/src python3 pipeline/experiments/tech_blog_engineering_focus_29/scripts/export_c_an_input_packs.py
  PYTHONPATH=pipeline/src python3 pipeline/experiments/tech_blog_engineering_focus_29/scripts/export_c_an_input_packs.py --dry-run
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS_DIR.parents[3]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.c_an_input import (  # noqa: E402
    build_input_packs,
    write_packs,
)

OUTPUT_DIR = REPO_ROOT / "data" / "work" / "c_an_input_packs"


def main() -> None:
    parser = argparse.ArgumentParser(
        description="index.json 112조합의 C안 입력 팩을 만든다"
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="파일을 쓰지 않고 통계와 경고만 출력",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=OUTPUT_DIR,
        help="팩 출력 디렉터리 (기본: data/work/c_an_input_packs)",
    )
    args = parser.parse_args()

    report = build_input_packs(REPO_ROOT)
    stats = report["stats"]
    print("packs:", stats["packs"])
    print("warnings:", stats["warnings"])
    print("no_area_data:", stats["no_area_data"])
    print("no_postings_match:", stats["no_postings_match"])

    if report["warnings"]:
        print()
        for warning in report["warnings"]:
            print(
                f"  [{warning['code']}] {warning['company_name']} "
                f"({warning['company_slug']}) / {warning['job_slug']}"
            )

    if args.dry_run:
        return

    write_packs(report, args.out)
    print()
    print("저장:", args.out)


if __name__ == "__main__":
    main()
