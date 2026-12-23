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
from career_compass_pipeline.analysis_validation import AnalysisValidationError, validate_analysis  # noqa: E402
from career_compass_pipeline.c_an_input import load_area_companies_by_name  # noqa: E402
from career_compass_pipeline.publish import publish_result  # noqa: E402
from career_compass_pipeline.publishing_gate import check_gate  # noqa: E402

GROUP_AREA_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
EXPERIENCE_PATH = PROJECT_ROOT / "data" / "experience.json"
FIXTURES_INDEX_PATH = PROJECT_ROOT / "data" / "fixtures" / "index.json"
PUBLISHED_ROOT = PROJECT_ROOT / "data" / "published"
RUNS_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"
WORK_DIR = PROJECT_ROOT / "data" / "work" / "refresh_loop"
REFRESH_MAX_SUGGESTIONS = 10  # regenerate_proposals.py 와 같은 값


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def evidence_ids(analysis: dict) -> set[str]:
    """게시본 근거 id(ev-<article_id>)에서 article_id 를 꺼낸다."""
    return {e["id"].removeprefix("ev-") for e in analysis.get("evidence", [])}


def merge_kept(result: dict, kept: dict, experience_catalog: dict) -> dict:
    """⑤ 갱신이 남긴 제안(게시본 그대로)을 더한 제안 앞에 붙이고, 검증 · 게이트를 합친 것으로 다시 본다.

    남긴 제안은 9월에 인용 대조를 통과한 것이라 다시 대조하지 않는다 — 게시본에는 quote 가 없다.
    인용 목록은 ⑤ 가 영역에 남은 글로 줄여 두었다. 근거 목록 · 칩은 convert_to_analysis 가
    지금 영역 파일로 다시 만든 것을 쓴다.
    """
    analysis = result["analysis"]
    for kind in ("new", "deepen"):
        kept_ids = {s["id"] for s in kept[kind]}
        analysis["suggestions"][kind] = kept[kind] + [s for s in analysis["suggestions"][kind] if s["id"] not in kept_ids]
    errors: list[str] = []
    try:
        validate_analysis(
            analysis,
            experience_catalog,
            min_new_suggestions=0,
            min_deepen_suggestions=0,
            # 갱신은 9월 상한 6 을 넘어 더한다 — 화면이 기본 4장만 보이고 나머지를 접는다(⑤ REFRESH_MAX_SUGGESTIONS)
            max_new_suggestions=REFRESH_MAX_SUGGESTIONS,
            max_deepen_suggestions=REFRESH_MAX_SUGGESTIONS,
        )
    except AnalysisValidationError as exc:
        errors = [line.removeprefix("- ") for line in str(exc).split("\n") if line.startswith("- ")] or [str(exc)]
    gate = None if errors else check_gate(analysis)
    return {**result, "analysis": analysis, "validation_errors": errors, "gate": gate, "publish": bool(gate and gate["publish"])}


def suggestion_ids(analysis: dict) -> set[str]:
    return {s["id"] for v in analysis.get("suggestions", {}).values() for s in v}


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
    published_combos = {(c["slug"], j["slug"]) for c in index["companies"] for j in c.get("jobs", [])}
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

    summary_path = WORK_DIR / loop_dir.name / "regenerate_summary.json"
    held = set()
    if summary_path.exists():
        held = {c["combo"] for c in load_json(summary_path).get("combos", []) if c.get("held")}

    rows = []
    for slug, job in targets:
        name = name_by_slug.get(slug, slug)
        label = f"{slug}/{job}"
        output_path = outputs_dir / slug / f"{job}.json"
        if (slug, job) not in published_combos:
            rows.append({"combo": label, "written": False, "reasons": ["not_published"]})
            print(f"[{label}] 게시 조합이 아니라 건너뜀")
            continue
        if not output_path.exists():
            rows.append({"combo": label, "written": False, "reasons": ["held" if label in held else "no_generation"]})
            print(f"[{label}] ⑤ 결과가 없어 건너뜀({'보류' if label in held else '생성 없음'}) — 지금 게시본을 그대로 둡니다")
            continue

        published_path = published_root / slug / f"{job}.json"
        before = load_json(published_path) if published_path.exists() else {}
        area_entry = areas_by_name.get(name)
        output = load_json(output_path)
        result = convert_to_analysis(
            output,
            area_entry[0].get("areas", []) if area_entry else [],
            experience_catalog,
            generated_at=generated_at,
            window_from=window_from.isoformat(),
            window_to=window_to.isoformat(),
            # 공고 매칭 수(counts.job)는 넘기지 않는다 — 공고는 분석 출처가 아니다(#281)
        )
        if "kept" in output:
            result = merge_kept(result, output["kept"], experience_catalog)
        outcome = publish_result(
            result,
            company_slug=slug,
            job_slug=job,
            published_root=published_root,
            published_index_path=index_path,
            fixtures_index_path=FIXTURES_INDEX_PATH,
        )
        after = load_json(published_path) if outcome["written"] else before
        new_evidence = evidence_ids(after) & new_ids if new_ids else evidence_ids(after) - evidence_ids(before)
        row = {
            "combo": label,
            "written": outcome["written"],
            "reasons": outcome["reasons"],
            "evidence_before": len(evidence_ids(before)),
            "evidence_after": len(evidence_ids(after)),
            # 수집 기록이 없으면 게시본에 없던 근거를 새 글로 센다(④ 는 새 글만 붙인다)
            "new_article_evidence": sorted(new_evidence),
            "removed_evidence": sorted(evidence_ids(before) - evidence_ids(after)),
            "suggestions_before": suggestion_count(before),
            "suggestions_after": suggestion_count(after),
            "suggestions_unchanged": len(suggestion_ids(before) & suggestion_ids(after)),
            # 화면에서 새 글이 보이는 곳은 카드 근거다 — 새 글을 인용한 카드 수
            "cards_citing_new": sum(
                1
                for v in after.get("suggestions", {}).values()
                for s in v
                if {e.removeprefix("ev-") for e in s["evidenceIds"]} & set(new_evidence)
            ),
            "mode": "incremental" if "kept" in output else "full",
        }
        rows.append(row)
        if outcome["written"]:
            print(
                f"[{label}] 게시 — 근거 {row['evidence_before']} → {row['evidence_after']}"
                f"(새 글 {len(row['new_article_evidence'])} · 빠짐 {len(row['removed_evidence'])}) · "
                f"제안 {row['suggestions_before']} → {row['suggestions_after']}(그대로 {row['suggestions_unchanged']}) · 새 글 인용 카드 {row['cards_citing_new']}"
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
                    "suggestions_after": sum(r["suggestions_after"] for r in written),
                    "suggestions_unchanged": sum(r["suggestions_unchanged"] for r in written),
                    "cards_citing_new": sum(r["cards_citing_new"] for r in written),
                },
                "human_touches": 0,
                "note": "; ".join(f"{r['combo']} {'게시' if r['written'] else '미게시 ' + ','.join(r['reasons'])}" for r in rows),
            },
        )
    # 영향받은 조합은 모두 게시되거나 ⑤ 보류(사용 정책 거부 — 9월 게시본이 맞는 결과)여야 ⑧ 까지 잇는다.
    # 그 밖에 못 쓴 조합(게시 기준 미달 · ⑤ 가 근거 없어 건너뜀)은 12개월 지난 근거나 이전 제안이
    # 화면에 남으니 멈춘다 — 사람이 보고 정한다. 대상이 0개면 "할 일 없음" 으로 잇는다(#274)
    left = [r["combo"] for r in rows if not r["written"] and r["reasons"] not in (["held"], ["not_published"])]
    if left:
        print(f"게시도 보류도 아닌 조합 {left} — 지금 게시본에 지난 근거가 남을 수 있어 멈춥니다")
        return 1
    if not written:
        print("다시 게시할 조합이 없습니다 — 할 일 없음(지금 게시본 유지)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
