"""수집 실행 여러 개를 하나로 합쳐 갱신 루프에 넘긴다 — 첫 갱신용 (#341).

    python pipeline/experiments/incremental_collect/scripts/merge_runs.py \
        --base first-1223 --older 20261127-0544 --older final-1010 --out first-1223m

RSS 가 기준일(9/12)까지 닿지 않는 회사는 오늘 수집에서 오래된 새 글이 빠진다. 예전 수집에만 남은
새 글을 오늘 수집(--base)에 더해 새 실행(--out)으로 쓴다. 규칙은 career_compass_pipeline.collect_merge.

결과는 data/work/incremental_collect/runs/<out>/ 에 articles.json · report.json 으로 쓰고,
data/research/incremental_collect/runs/<out>.json 에 실행 보고를 남긴다. 갱신 루프는
`run_refresh_loop.py --use-run <out>` 으로 이 실행을 읽는다.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))

from career_compass_pipeline.collect_merge import merge_records, merge_report  # noqa: E402

WORK_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"
RESEARCH_DIR = PROJECT_ROOT / "data" / "research" / "incremental_collect" / "runs"


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base", required=True, help="기준 수집 실행 ID (가장 최근 것)")
    parser.add_argument("--older", action="append", required=True, help="새 글을 더할 예전 수집 실행 ID (여러 번)")
    parser.add_argument("--out", required=True, help="합친 결과의 실행 ID")
    args = parser.parse_args()

    out_dir = WORK_DIR / args.out
    if out_dir.exists():
        sys.exit(f"{out_dir} 가 이미 있습니다. 다른 --out 을 쓰세요")
    missing = [r for r in [args.base, *args.older] if not (WORK_DIR / r / "articles.json").exists()]
    if missing:
        sys.exit(f"수집 레코드가 없는 실행입니다: {', '.join(missing)}")

    base = load_json(WORK_DIR / args.base / "articles.json")
    older = [(run_id, load_json(WORK_DIR / run_id / "articles.json")) for run_id in args.older]
    records, added = merge_records(base, older)

    older_reports = {}
    for run_id in args.older:
        path = WORK_DIR / run_id / "report.json"
        older_reports[run_id] = load_json(path) if path.exists() else {}
    report = merge_report(load_json(WORK_DIR / args.base / "report.json"), args.out, older_reports, added)

    write_json(out_dir / "articles.json", records)
    write_json(out_dir / "report.json", report)
    write_json(RESEARCH_DIR / f"{args.out}.json", report)

    per_company: dict[str, int] = {}
    for _, record in added:
        per_company[record["company"]] = per_company.get(record["company"], 0) + 1
    print(
        json.dumps(
            {
                "out": args.out,
                "base_records": len(base),
                "added": len(added),
                "records": len(records),
                "merged_from": report["merged_from"],
                "added_by_company": dict(sorted(per_company.items(), key=lambda kv: -kv[1])),
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
