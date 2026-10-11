"""수집 한 번의 결과를 본 글 장부에 합친다 — 갱신 루프의 마지막 단계 (#274 ⑧).

    python pipeline/experiments/incremental_collect/scripts/update_seen.py --run final-1010 --only "kt cloud"
    python pipeline/experiments/incremental_collect/scripts/update_seen.py --run final-1010 --only "kt cloud" --dry-run

결론이 난 글(본문을 받음 · 죽은 링크 · 위젯)은 장부에 적고, 본문을 못 받은 글은 다시
시도하도록 retry 에 둔다. 판정은 career_compass_pipeline.seen_ledger 가 한다.

run_incremental.py 가 아니라 따로 두는 이유: 장부는 루프가 끝까지 돈 뒤에만 갱신해야
한다. 중간 단계가 실패하면 다음 수집에서 같은 글을 다시 새 글로 받아 이어 갈 수 있고,
B · C 의 개발용 실행(--run-id dev-*)은 장부를 건드리지 않는다.

--only 로 루프를 끝까지 거친 회사만 적는다. 수집 실행에는 33곳이 다 들어 있어도, 요약 · 영역 ·
게시를 거치지 않은 회사의 글을 본 글로 적으면 다음 수집에서 새 글로 나오지 않는다(#274 C 리뷰).
--only 를 안 주면 그 실행에서 오류 없이 수집된 회사를 모두 적는다.

환경변수 REFRESH_STEP_REPORT 가 있으면 그 경로에 건수를 남긴다(run_refresh_loop.py 가 모은다).
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))

from career_compass_pipeline.seen_ledger import empty_ledger, merge_run  # noqa: E402

# run_incremental.py 와 같은 경로. 그쪽을 import 하면 수집 의존성(trafilatura · playwright)까지 딸려 온다.
BASELINE_GLOB = str(PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "group*_areas.json")
WORK_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"
SEEN_FILE = PROJECT_ROOT / "data" / "research" / "incremental_collect" / "seen_articles.json"


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def baseline_ids() -> set[str]:
    ids: set[str] = set()
    for path in sorted(glob.glob(BASELINE_GLOB)):
        doc = load_json(Path(path))
        companies = doc if isinstance(doc, list) else doc.get("companies", [doc])
        for company in companies:
            for area in company.get("areas") or []:
                for ev in area.get("evidence") or []:
                    if ev.get("article_id"):
                        ids.add(ev["article_id"])
    return ids


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--run", required=True, help="합칠 수집 실행 ID (data/work/incremental_collect/runs/<ID>)")
    parser.add_argument("--only", action="append", help="이 회사만 장부에 적는다 (여러 번 지정 가능)")
    parser.add_argument("--dry-run", action="store_true", help="건수만 보이고 장부는 쓰지 않는다")
    args = parser.parse_args()

    run_dir = WORK_DIR / args.run
    meta = load_json(run_dir / "report.json")
    if meta.get("no_content"):
        sys.exit(f"{args.run} 은 본문 추출을 건너뛴 실행이라 결론 난 글이 없습니다. 장부에 합치지 않습니다.")
    records = load_json(run_dir / "articles.json")
    collected = [c["company"] for c in meta.get("companies", []) if not c.get("error")]
    if args.only:
        unknown = sorted(set(args.only) - set(collected))
        if unknown:
            sys.exit(f"{args.run} 에 오류 없이 수집된 기록이 없는 회사입니다: {', '.join(unknown)}")
        companies = args.only
    else:
        companies = collected

    ledger = load_json(SEEN_FILE) if SEEN_FILE.exists() else empty_ledger()
    before = len(ledger.get("articles", {}))
    counts = merge_run(
        ledger,
        records,
        run_id=args.run,
        as_of=meta["as_of"],
        companies=companies,
        baseline_ids=baseline_ids() if not SEEN_FILE.exists() else (),
    )
    summary = {
        "run_id": args.run,
        "companies": len(companies),
        "records": len(records),
        **counts,
        "seen_before": before,
        "seen_after": len(ledger["articles"]),
        "retry_after": len(ledger["retry"]),
        "last_runs": {c: ledger["last_runs"][c] for c in companies},
        "dry_run": args.dry_run,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    if not args.dry_run:
        save_json(SEEN_FILE, ledger)
        print(f"저장: {SEEN_FILE.relative_to(PROJECT_ROOT)}")
    if report_path := os.environ.get("REFRESH_STEP_REPORT"):
        save_json(Path(report_path), {"counts": summary})


if __name__ == "__main__":
    main()
