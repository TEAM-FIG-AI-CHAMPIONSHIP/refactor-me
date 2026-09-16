"""C안 생성기 출력을 일괄 변환해 포함/제외 요약을 출력합니다 (미리보기 CLI).

``data/work/c_an_outputs/{company}/{job}.json``에 생성기 출력
(``C_AN_SCHEMA.md`` 형식)이 있는 조합만 처리합니다. 아직 생성되지 않은
조합은 "생성 결과 없음"으로 건너뜁니다 — 생성 담당(#124)의 112회 호출을
기다릴 필요 없이, 있는 것만으로 먼저 돌려볼 수 있게 하기 위해서입니다.

**기본값으로 ``data/published``에 쓰지 않습니다.** 변환 결과는
``data/work/published_preview/``에만 씁니다 (published 이동은 별도
합의 커밋의 몫 — 작업 지시 3절).

실행 (저장소 루트에서)::

    python pipeline/experiments/analysis_preview/run_preview.py

옵션:
    --outputs-dir PATH   생성기 출력 디렉터리 (기본: data/work/c_an_outputs)
    --preview-dir PATH   미리보기 결과 출력 디렉터리 (기본: data/work/published_preview)
"""

from __future__ import annotations

import argparse
import datetime as _dt
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.analysis_converter import convert_to_analysis  # noqa: E402
from career_compass_pipeline.c_an_input import load_area_companies_by_name  # noqa: E402

INDEX_PATH = REPO_ROOT / "data" / "fixtures" / "index.json"
GROUP_AREA_DIR = REPO_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
EXPERIENCE_PATH = REPO_ROOT / "data" / "experience.json"
DEFAULT_OUTPUTS_DIR = REPO_ROOT / "data" / "work" / "c_an_outputs"
DEFAULT_PREVIEW_DIR = REPO_ROOT / "data" / "work" / "published_preview"
SUMMARY_PATH = REPO_ROOT / "data" / "work" / "preview_summary.json"

_COL_WIDTHS = (14, 10, 8, 34, 10, 18, 14)


def _print_row(*cols: str) -> None:
    print(" | ".join(str(c).ljust(w) for c, w in zip(cols, _COL_WIDTHS)))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--outputs-dir", type=Path, default=DEFAULT_OUTPUTS_DIR)
    parser.add_argument("--preview-dir", type=Path, default=DEFAULT_PREVIEW_DIR)
    args = parser.parse_args()

    index = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
    experience_catalog = json.loads(EXPERIENCE_PATH.read_text(encoding="utf-8"))
    areas_by_name = load_area_companies_by_name(GROUP_AREA_DIR)

    generated_at = index.get("generatedAt", "")
    window_to = generated_at[:10] if generated_at else _dt.date.today().isoformat()
    window_from = (_dt.date.fromisoformat(window_to) - _dt.timedelta(days=365)).isoformat()

    args.preview_dir.mkdir(parents=True, exist_ok=True)

    rows: list[dict] = []
    _print_row("company", "job", "publish", "reasons", "new_count", "blog_evidence", "dropped_quotes")

    for company in index.get("companies", []):
        slug = company["slug"]
        name = company["name"]
        area_entry = areas_by_name.get(name)
        areas = area_entry[0].get("areas", []) if area_entry else []

        for job in company.get("jobs", []):
            job_slug = job["slug"]
            output_path = args.outputs_dir / slug / f"{job_slug}.json"

            if not output_path.exists():
                rows.append(
                    {
                        "company": slug,
                        "job": job_slug,
                        "publish": None,
                        "reasons": ["no_generation"],
                        "new_count": None,
                        "blog_evidence_count": None,
                        "dropped_quotes": None,
                    }
                )
                continue

            generator_output = json.loads(output_path.read_text(encoding="utf-8"))
            result = convert_to_analysis(
                generator_output,
                areas,
                experience_catalog,
                generated_at=generated_at,
                window_from=window_from,
                window_to=window_to,
            )

            reasons = list(result["validation_errors"])
            new_count = len(result["analysis"]["suggestions"]["new"])
            blog_count = None
            if result["gate"] is not None:
                reasons.extend(result["gate"]["reasons"])
                blog_count = result["gate"]["stats"]["blog_evidence_count"]

            rows.append(
                {
                    "company": slug,
                    "job": job_slug,
                    "publish": result["publish"],
                    "reasons": reasons,
                    "new_count": new_count,
                    "blog_evidence_count": blog_count,
                    "dropped_quotes": len(result["dropped_evidence_quote"]),
                }
            )

            _print_row(
                slug,
                job_slug,
                str(result["publish"]),
                ",".join(reasons) or "-",
                new_count,
                blog_count if blog_count is not None else "-",
                len(result["dropped_evidence_quote"]),
            )

            if result["publish"]:
                out_path = args.preview_dir / slug / f"{job_slug}.json"
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_text(
                    json.dumps(result["analysis"], ensure_ascii=False, indent=2),
                    encoding="utf-8",
                )

    SUMMARY_PATH.parent.mkdir(parents=True, exist_ok=True)
    SUMMARY_PATH.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")

    no_generation = sum(1 for r in rows if r["reasons"] == ["no_generation"])
    published = sum(1 for r in rows if r["publish"])
    excluded = sum(1 for r in rows if r["publish"] is False)

    print()
    print(f"전체 {len(rows)}건 중 생성 결과 없음 {no_generation}건, "
          f"게시 {published}건, 제외 {excluded}건")
    print(f"미리보기 Analysis → {args.preview_dir}")
    print(f"요약 → {SUMMARY_PATH}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
