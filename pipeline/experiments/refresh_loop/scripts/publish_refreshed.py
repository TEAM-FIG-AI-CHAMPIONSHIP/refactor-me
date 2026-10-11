"""⑥ 다시 만든 조합만 게시본에 쓴다 (#274 C).

입력
    {loop_dir}/affected.json                         영향받은 회사×직무 (B)
    data/work/refresh_loop/<loop_id>/c_an_outputs/   ⑤ regenerate_proposals.py 결과

run_publish.py 와 같은 함수(convert_to_analysis → publish_result)를 쓰되 두 가지가 다르다.

- **영향받은 조합만** 돈다. run_publish.py 는 index.json 의 79조합을 모두 돌고
  data/work/c_an_outputs 에 남은 9월 산출물까지 다시 쓴다
- 다시 만든 조합의 분석 기간은 **오늘 기준 12개월**이다. ⑦ 이 오늘 기준 12개월 지난 근거를
  뺐으니 화면의 기간도 그에 맞춘다. 나머지 조합의 기간은 건드리지 않는다

인용이 요약에 실제로 있는지와 게시 기준(근거 2편 · 신규 제안 수)은 convert_to_analysis 가
9월과 같은 규칙으로 본다. 게시 기준을 못 넘은 조합은 쓰지 않고 이전 게시본을 그대로 둔다.
index.json 의 근거 수는 publish_result 가 다시 센다.

커밋 · push · PR 은 하지 않는다 — ⑧ 장부까지 끝난 뒤 한 번에 한다(#274).

    python pipeline/experiments/refresh_loop/scripts/publish_refreshed.py \\
        --loop-dir data/research/refresh_loop/dev --published-root /tmp/published-test
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import shutil
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))

from career_compass_pipeline.analysis_converter import convert_to_analysis  # noqa: E402
from career_compass_pipeline.c_an_input import load_area_companies_by_name  # noqa: E402
from career_compass_pipeline.posting_counts import load_posting_counts, load_posting_tokens  # noqa: E402
from career_compass_pipeline.publish import publish_result  # noqa: E402

GROUP_AREA_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
POSTING_MATCH_DIR = PROJECT_ROOT / "data" / "research" / "area_postings_match" / "json"
EXPERIENCE_PATH = PROJECT_ROOT / "data" / "experience.json"
FIXTURES_INDEX_PATH = PROJECT_ROOT / "data" / "fixtures" / "index.json"
PUBLISHED_ROOT = PROJECT_ROOT / "data" / "published"
RUNS_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"
WORK_DIR = PROJECT_ROOT / "data" / "work" / "refresh_loop"


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def evidence_ids(analysis: dict) -> set[str]:
    """게시본 근거 id(ev-<article_id>)에서 article_id 를 꺼낸다."""
    return {e["id"].removeprefix("ev-") for e in analysis.get("evidence", [])}


def suggestion_count(analysis: dict) -> int:
    return sum(len(v) for v in analysis.get("suggestions", {}).values())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--loop-dir", default=os.getenv("REFRESH_LOOP_DIR"))
    parser.add_argument("--collect-run", default=os.getenv("REFRESH_COLLECT_RUN"), help="새 글 id 를 셀 수집 실행")
    parser.add_argument(
        "--published-root", type=Path, default=PUBLISHED_ROOT, help="시험할 때는 다른 폴더 (지금 게시본을 복사해 씁니다)"
    )
    args = parser.parse_args()
    if not args.loop_dir:
        sys.exit("--loop-dir 또는 REFRESH_LOOP_DIR 가 필요합니다")

    loop_dir = PROJECT_ROOT / args.loop_dir
    outputs_dir = WORK_DIR / loop_dir.name / "c_an_outputs"
    published_root = args.published_root
    if published_root != PUBLISHED_ROOT and not published_root.exists():
        shutil.copytree(PUBLISHED_ROOT, published_root)
    index_path = published_root / "index.json"

    index = load_json(index_path)
    slug_by_name = {c["name"]: c["slug"] for c in index["companies"]}
    name_by_slug = {v: k for k, v in slug_by_name.items()}
    affected = load_json(loop_dir / "affected.json")
    targets = sorted({(slug_by_name.get(a["company"], a["company"]), a["role"]) for a in affected})

    new_ids = set()
    if args.collect_run and (RUNS_DIR / args.collect_run / "articles.json").exists():
        new_ids = {r["article_id"] for r in load_json(RUNS_DIR / args.collect_run / "articles.json")}

    now = dt.datetime.now(dt.timezone.utc)
    generated_at = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    window_to = now.date()
    window_from = window_to - dt.timedelta(days=365)
    experience_catalog = load_json(EXPERIENCE_PATH)
    areas_by_name = load_area_companies_by_name(GROUP_AREA_DIR)

    rows = []
    for slug, job in targets:
        name = name_by_slug.get(slug, slug)
        label = f"{slug}/{job}"
        output_path = outputs_dir / slug / f"{job}.json"
        if not output_path.exists():
            rows.append({"combo": label, "written": False, "reasons": ["no_generation"]})
            print(f"[{label}] ⑤ 결과가 없어 건너뜀 — 지금 게시본을 그대로 둡니다")
            continue

        published_path = published_root / slug / f"{job}.json"
        before = load_json(published_path) if published_path.exists() else {}
        area_entry = areas_by_name.get(name)
        result = convert_to_analysis(
            load_json(output_path),
            area_entry[0].get("areas", []) if area_entry else [],
            experience_catalog,
            generated_at=generated_at,
            window_from=window_from.isoformat(),
            window_to=window_to.isoformat(),
            posting_counts=load_posting_counts(POSTING_MATCH_DIR, name),
            posting_tokens=load_posting_tokens(POSTING_MATCH_DIR, name),
        )
        # 다시 만든 조합에는 공고 근거가 실리지 않는다(블로그 근거로만 다시 만듦 · 공고는 범위 밖).
        # 칩의 counts.job 은 9월 공고 매칭 수가 그대로 남아 근거와 어긋나므로, 남은 공고 근거 수로 맞춘다(#274 A)
        analysis = result["analysis"]
        job_ids = {e["id"] for e in analysis.get("evidence", []) if e.get("source") == "job"}
        for domain in analysis.get("domains", []):
            if "job" in (domain.get("counts") or {}):
                domain["counts"]["job"] = len(job_ids & set(domain.get("evidenceIds", [])))
        outcome = publish_result(
            result,
            company_slug=slug,
            job_slug=job,
            published_root=published_root,
            published_index_path=index_path,
            fixtures_index_path=FIXTURES_INDEX_PATH,
        )
        after = load_json(published_path) if outcome["written"] else before
        row = {
            "combo": label,
            "written": outcome["written"],
            "reasons": outcome["reasons"],
            "evidence_before": len(evidence_ids(before)),
            "evidence_after": len(evidence_ids(after)),
            "new_article_evidence": sorted(evidence_ids(after) & new_ids),
            "removed_evidence": sorted(evidence_ids(before) - evidence_ids(after)),
            "suggestions_before": suggestion_count(before),
            "suggestions_after": suggestion_count(after),
        }
        rows.append(row)
        if outcome["written"]:
            print(
                f"[{label}] 게시 — 근거 {row['evidence_before']} → {row['evidence_after']}"
                f"(새 글 {len(row['new_article_evidence'])} · 빠짐 {len(row['removed_evidence'])}) · "
                f"제안 {row['suggestions_before']} → {row['suggestions_after']}"
            )
        else:
            print(f"[{label}] 게시 기준 미달 — 지금 게시본을 그대로 둡니다: {outcome['reasons']}")

    save_json(WORK_DIR / loop_dir.name / "publish_summary.json", rows)
    written = [r for r in rows if r["written"]]

    step_report = os.getenv("REFRESH_STEP_REPORT")
    if step_report:
        save_json(
            Path(step_report),
            {
                "counts": {
                    "affected": len(targets),
                    "published": len(written),
                    "new_article_evidence": sum(len(r["new_article_evidence"]) for r in written),
                    "removed_evidence": sum(len(r["removed_evidence"]) for r in written),
                },
                "human_touches": 0,
                "note": "; ".join(f"{r['combo']} {'게시' if r['written'] else '미게시 ' + ','.join(r['reasons'])}" for r in rows),
            },
        )
    # 하나도 못 썼으면 화면이 그대로라 루프가 이어진 게 아니다 — 멈춘다.
    # 다만 다시 만들 조합이 없거나(④ 가 아무것도 못 붙임) 모두 ⑤ 보류(사용 정책 거부)면
    # "할 일 없음" 이다 — 9월 게시본이 맞는 결과라 ⑧ 까지 잇는다(#274 A)
    if written or all(r["reasons"] == ["no_generation"] for r in rows):
        if not written:
            print("다시 게시할 조합이 없습니다 — 할 일 없음(지금 게시본 유지)")
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
