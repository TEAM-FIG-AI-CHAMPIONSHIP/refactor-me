"""1년 지난 근거를 빼서 블로그 근거가 기준 밑으로 준 조합을 화면에서 내린다 (#341).

⑦ 이 영역 파일에서 지난 근거를 빼면, 어떤 조합은 근거 글이 게시 기준
(``publishing_gate.DEFAULT_MIN_BLOG_EVIDENCE``, 2편) 밑으로 준다. 그런 조합은 ⑥ 에서
게이트(``below_min_blog_evidence``)에 걸려 지난 근거가 든 게시본이 그대로 남고, ⑥ 은
멈춘다. 11/27 에 정한 대로(#287 11/27 댓글 3번) 원칙대로 빼고, 뺀 목록을 갱신 PR 에 적는다.

고르는 기준은 9월 재집계(``role_relabel/build_index.py``)와 같다 — 영역 파일에서 그 조합이
받는 고유 글 수가 기준 미만이면 뺀다. 다만 build_index 처럼 index.json 을 통째로 다시 쓰지
않고, 빠지는 조합만 ``publish.unpublish_combo`` 로 내린다(다른 조합의 근거 수는 ⑥ 이 센 값을 둔다).

기본은 미리보기이고, 실제로 내리려면 ``--apply`` 를 준다.

    python pipeline/experiments/refresh_loop/scripts/drop_below_threshold.py
    python pipeline/experiments/refresh_loop/scripts/drop_below_threshold.py --apply --out data/research/refresh_loop/<id>/dropped.json
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))

from career_compass_pipeline.c_an_input import _areas_for_job, load_area_companies_by_name  # noqa: E402
from career_compass_pipeline.publish import unpublish_combo  # noqa: E402
from career_compass_pipeline.publishing_gate import DEFAULT_MIN_BLOG_EVIDENCE  # noqa: E402

GROUP_AREA_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
PUBLISHED_ROOT = PROJECT_ROOT / "data" / "published"


def below_threshold(index: dict, areas_by_name: dict, threshold: int) -> list[dict]:
    rows = []
    for company in index["companies"]:
        entry = areas_by_name.get(company["name"])
        if entry is None:
            continue
        for job in company.get("jobs", []):
            ids = {ev["article_id"] for area in _areas_for_job(entry[0], job["slug"]) for ev in area["evidence"]}
            if len(ids) < threshold:
                rows.append(
                    {
                        "combo": f"{company['slug']}/{job['slug']}",
                        "company": company["name"],
                        "job": job["name"],
                        "area_articles": len(ids),
                        "published_evidence": job.get("evidenceCount"),
                    }
                )
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--apply", action="store_true", help="index.json 에서 빼고 게시 파일을 지운다")
    parser.add_argument("--threshold", type=int, default=DEFAULT_MIN_BLOG_EVIDENCE)
    parser.add_argument("--published-root", type=Path, default=PUBLISHED_ROOT)
    parser.add_argument("--out", type=Path, help="내린 목록을 남길 JSON 경로")
    args = parser.parse_args()

    index_path = args.published_root / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    rows = below_threshold(index, load_area_companies_by_name(GROUP_AREA_DIR), args.threshold)

    print(f"기준: 영역의 근거 글 {args.threshold}편 이상 · 내릴 조합 {len(rows)}개")
    for r in rows:
        print(f"  - {r['combo']} ({r['company']} {r['job']}) 영역 글 {r['area_articles']}편 · 게시본 근거 {r['published_evidence']}")
    if not args.apply:
        print("\n미리보기입니다. 실제로 내리려면 --apply 를 주세요.")
        return 0

    for r in rows:
        slug, job = r["combo"].split("/")
        r["unpublished"] = unpublish_combo(
            company_slug=slug, job_slug=job, published_root=args.published_root, published_index_path=index_path
        )
    if args.out:
        out = args.out if args.out.is_absolute() else PROJECT_ROOT / args.out
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(
            json.dumps(
                {"as_of": dt.date.today().isoformat(), "threshold": args.threshold, "dropped": rows},
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
    print(f"\n{sum(1 for r in rows if r['unpublished'])}개를 내렸습니다.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
