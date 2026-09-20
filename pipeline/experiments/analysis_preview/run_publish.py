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
from career_compass_pipeline.posting_counts import (  # noqa: E402
    load_posting_counts,
    load_posting_tokens,
)
from career_compass_pipeline.publish import publish_result  # noqa: E402

FIXTURES_INDEX_PATH = REPO_ROOT / "data" / "fixtures" / "index.json"
GROUP_AREA_DIR = REPO_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
POSTING_MATCH_DIR = REPO_ROOT / "data" / "research" / "area_postings_match" / "json"
EXPERIENCE_PATH = REPO_ROOT / "data" / "experience.json"
DEFAULT_OUTPUTS_DIR = REPO_ROOT / "data" / "work" / "c_an_outputs"
PUBLISHED_ROOT = REPO_ROOT / "data" / "published"
PUBLISHED_INDEX_PATH = PUBLISHED_ROOT / "index.json"
SUMMARY_PATH = REPO_ROOT / "data" / "work" / "publish_summary.json"

_COL_WIDTHS = (14, 10, 8, 34)


def _print_row(*cols: str) -> None:
    print(" | ".join(str(c).ljust(w) for c, w in zip(cols, _COL_WIDTHS)))


def _declaration_index_path() -> Path:
    """순회 기준이 되는 **선언 정본**의 경로.

    ``data/published/index.json`` 이 정본입니다 — 재분류(role_relabel ④)와
    근거 재집계로 ``build_index.py`` 가 다시 만든 목록이라, 게이트(근거 2편)를
    넘을 조합만 들어 있습니다. ``data/fixtures/index.json`` 은 그 이전 목록이라
    지금은 ``published`` 가 아직 없을 때 부트스트랩하는 씨앗으로만 씁니다
    (``publish.ensure_published_index``, ``c_an_input`` 모듈 docstring 과 같은
    기준).

    fixtures 를 순회하면 선언에서 빠진 조합까지 돌게 되고, ``c_an_outputs/`` 에
    옛 회차 산출물이 남아 있으면 그게 게시 대상이 됩니다 — 실제로 `#161`
    재생성 중에 세 명 중 두 명이 서로 다른 경로로 이 함정을 만났습니다.
    """
    return (
        PUBLISHED_INDEX_PATH
        if PUBLISHED_INDEX_PATH.exists()
        else FIXTURES_INDEX_PATH
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--outputs-dir", type=Path, default=DEFAULT_OUTPUTS_DIR)
    args = parser.parse_args()

    index_path = _declaration_index_path()
    index = json.loads(index_path.read_text(encoding="utf-8"))
    print(f"순회 기준: {index_path.relative_to(REPO_ROOT)}")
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
        posting_counts = load_posting_counts(POSTING_MATCH_DIR, name)
        posting_tokens = load_posting_tokens(POSTING_MATCH_DIR, name)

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
                posting_counts=posting_counts,
                posting_tokens=posting_tokens,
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
