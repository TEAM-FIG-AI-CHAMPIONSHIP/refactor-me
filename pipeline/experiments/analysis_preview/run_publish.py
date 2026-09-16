"""C안 생성기 출력을 일괄 변환해 실제로 ``data/published``에 씁니다.

``run_preview.py``와 같은 방식으로 ``data/work/c_an_outputs/{company}/{job}.json``
(``C_AN_SCHEMA.md`` 형식)을 순회하되, 이 스크립트는 미리보기 디렉터리가
아니라 **``data/published``에 직접 씁니다** — 실행하면 웹이 읽는 실제
데이터가 바뀝니다. 먼저 ``run_preview.py``로 게시/제외 결과를 확인한 뒤
돌리세요.

게시 대상이 아닌 조합은 건드리지 않습니다(``publish_result`` 참고) — 이미
게시돼 있던 이전 결과가 있어도 그대로 둡니다.

실행 (저장소 루트에서)::

    python pipeline/experiments/analysis_preview/run_publish.py

옵션:
    --outputs-dir PATH   생성기 출력 디렉터리 (기본: data/work/c_an_outputs)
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
from career_compass_pipeline.publish import publish_result  # noqa: E402

FIXTURES_INDEX_PATH = REPO_ROOT / "data" / "fixtures" / "index.json"
GROUP_AREA_DIR = REPO_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
EXPERIENCE_PATH = REPO_ROOT / "data" / "experience.json"
DEFAULT_OUTPUTS_DIR = REPO_ROOT / "data" / "work" / "c_an_outputs"
PUBLISHED_ROOT = REPO_ROOT / "data" / "published"
PUBLISHED_INDEX_PATH = PUBLISHED_ROOT / "index.json"
SUMMARY_PATH = REPO_ROOT / "data" / "work" / "publish_summary.json"

_COL_WIDTHS = (14, 10, 8, 34)


def _print_row(*cols: str) -> None:
    print(" | ".join(str(c).ljust(w) for c, w in zip(cols, _COL_WIDTHS)))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--outputs-dir", type=Path, default=DEFAULT_OUTPUTS_DIR)
    args = parser.parse_args()

    # index.json은 부트스트랩 대상이라 읽기 전용으로만 쓰고, 회사·직무 순회는
    # fixtures index(정본)를 기준으로 합니다 — run_preview.py와 동일한 이유입니다.
    index = json.loads(FIXTURES_INDEX_PATH.read_text(encoding="utf-8"))
    experience_catalog = json.loads(EXPERIENCE_PATH.read_text(encoding="utf-8"))
    areas_by_name = load_area_companies_by_name(GROUP_AREA_DIR)

    generated_at = index.get("generatedAt", "")
    window_to = generated_at[:10] if generated_at else _dt.date.today().isoformat()
    window_from = (_dt.date.fromisoformat(window_to) - _dt.timedelta(days=365)).isoformat()

    rows: list[dict] = []
    _print_row("company", "job", "written", "reasons")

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
                    {"company": slug, "job": job_slug, "written": None, "reasons": ["no_generation"]}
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

            outcome = publish_result(
                result,
                company_slug=slug,
                job_slug=job_slug,
                published_root=PUBLISHED_ROOT,
                published_index_path=PUBLISHED_INDEX_PATH,
                fixtures_index_path=FIXTURES_INDEX_PATH,
            )

            rows.append(
                {
                    "company": slug,
                    "job": job_slug,
                    "written": outcome["written"],
                    "reasons": outcome["reasons"],
                }
            )
            _print_row(slug, job_slug, str(outcome["written"]), ",".join(outcome["reasons"]) or "-")

    SUMMARY_PATH.parent.mkdir(parents=True, exist_ok=True)
    SUMMARY_PATH.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")

    no_generation = sum(1 for r in rows if r["reasons"] == ["no_generation"])
    written = sum(1 for r in rows if r["written"])
    skipped = sum(1 for r in rows if r["written"] is False)

    print()
    print(f"전체 {len(rows)}건 중 생성 결과 없음 {no_generation}건, "
          f"게시 {written}건, 제외 {skipped}건")
    print(f"게시 위치 → {PUBLISHED_ROOT}")
    print(f"요약 → {SUMMARY_PATH}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
