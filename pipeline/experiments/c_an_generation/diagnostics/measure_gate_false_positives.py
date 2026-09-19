"""title 레이어가 떨어뜨린 근거 중 실제로 인용이 틀린 게 몇 개인지 센다.

``#150`` 재현 스크립트 (3/5). 같은 응답을 두 번 검증한다:

  - ``min_title_overlap=0.3``  현행
  - ``min_title_overlap=0.0``  title 레이어 사실상 OFF

두 결과의 차이가 곧 title 레이어 때문에 버려진 근거이고, 그 중 quote
검증(레이어 3)까지 통과한 것은 **오탐**이다.

로컬 응답 파일(``data/work/...``, gitignored)이 있어야 돌아간다.
본인이 돌린 조합만 집계되므로, 각자 자기 담당분으로 실행하면 된다.

사용법:
  python3 pipeline/experiments/c_an_generation/diagnostics/measure_gate_false_positives.py
"""

from __future__ import annotations

import collections
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "pipeline" / "src"))

from _common import (  # noqa: E402
    RESPONSES_DIR,
    areas_for_slug,
    load_company_areas,
    load_slug_to_name,
)
from career_compass_pipeline.proposal_validator import validate_proposals  # noqa: E402


def main() -> int:
    if not RESPONSES_DIR.exists():
        print(f"응답 디렉터리가 없습니다: {RESPONSES_DIR}", file=sys.stderr)
        print("담당자 스킬(c-an-{이름})을 먼저 실행하세요.", file=sys.stderr)
        return 1

    by_name = load_company_areas()
    slug2name = load_slug_to_name()
    response_files = sorted(RESPONSES_DIR.glob("*.json"))
    if not response_files:
        print(f"응답 파일이 없습니다: {RESPONSES_DIR}", file=sys.stderr)
        return 1

    totals: collections.Counter = collections.Counter()
    print(f"{'combo':30}{'총':>5}{'현행':>6}{'완화':>6}{'title탈락':>9}{'quote탈락':>10}")
    print("-" * 68)

    for path in response_files:
        response = json.loads(path.read_text(encoding="utf-8"))
        stem_slug, _, stem_job = path.stem.partition("__")
        slug = response.get("company", {}).get("slug") or stem_slug
        job = response.get("job", {}).get("slug") or stem_job

        areas = areas_for_slug(slug, by_name, slug2name)
        if areas is None:
            print(f"{slug}/{job:9} Area 데이터 없음 — 건너뜀")
            continue

        corpus = [ev for area in areas for ev in area.get("evidence", [])]
        suggestions = response.get("suggestions", {})
        # 응답 스키마는 "deepen", validate_proposals는 "deep_dive"를 쓴다
        proposals = {
            "new": suggestions.get("new", []),
            "deep_dive": suggestions.get("deepen", []),
        }

        strict = validate_proposals(proposals, corpus)
        loose = validate_proposals(proposals, corpus, min_title_overlap=0.0)
        strict_reasons = collections.Counter(d["reason"] for d in strict["dropped_evidence"])
        loose_reasons = collections.Counter(d["reason"] for d in loose["dropped_evidence"])

        row = {
            "total": strict["stats"]["total_evidence"],
            "kept_strict": strict["stats"]["kept_evidence"],
            "kept_loose": loose["stats"]["kept_evidence"],
            "drop_title": strict_reasons["invalid_engineering_focus"],
            "drop_quote_loose": loose_reasons["quote_not_grounded"],
        }
        totals.update(row)
        print(
            f"{slug + '/' + job:30}{row['total']:>5}{row['kept_strict']:>6}"
            f"{row['kept_loose']:>6}{row['drop_title']:>9}{row['drop_quote_loose']:>10}"
        )

    print("-" * 68)
    print(
        f"{'합계':30}{totals['total']:>5}{totals['kept_strict']:>6}"
        f"{totals['kept_loose']:>6}{totals['drop_title']:>9}{totals['drop_quote_loose']:>10}"
    )

    recovered = totals["kept_loose"] - totals["kept_strict"]
    dropped = totals["drop_title"]
    print("\ntitle 레이어를 끄면:")
    print(f"  회복되는 근거: {recovered}개 (quote 검증은 통과한 것들)")
    if dropped:
        print(
            f"  현행 title 탈락 {dropped}개 중 {recovered}개"
            f"({recovered / dropped * 100:.0f}%)가 인용은 정확했음 → 오탐"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
