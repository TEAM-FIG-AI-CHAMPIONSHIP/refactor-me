"""담당자별 코퍼스 노출도 — 각자 담당 회사의 근거 중 몇 %가 게이트에서 탈락하는지.

``#150`` 재현 스크립트 (2/5). 응답 파일 없이 **코퍼스만으로** 계산하므로
다른 담당자 몫도 추정할 수 있다. 실제 응답 기준 손실은
``measure_gate_false_positives.py``로 확인한다.

사용법:
  python3 pipeline/experiments/c_an_generation/diagnostics/owner_exposure.py
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "pipeline" / "src"))

from _common import (  # noqa: E402
    OWNERS,
    areas_for_slug,
    dedup_evidence,
    load_company_areas,
    load_slug_to_name,
)
from career_compass_pipeline.proposal_validator import is_engineering_focus_valid  # noqa: E402


def main() -> int:
    by_name = load_company_areas()
    slug2name = load_slug_to_name()

    print(f"{'담당':6}{'회사':>4}{'근거':>7}{'통과':>7}{'탈락':>7}{'탈락률':>8}   최악 회사")
    print("-" * 74)
    for owner, slugs in OWNERS.items():
        total = passed = 0
        per_company: list[tuple[str, float | None, int, int]] = []
        for slug in slugs:
            areas = areas_for_slug(slug, by_name, slug2name)
            if areas is None:
                per_company.append((slug, None, 0, 0))
                continue
            evidence = dedup_evidence(areas)
            count = len(evidence)
            ok = sum(1 for ev in evidence.values() if is_engineering_focus_valid(ev))
            total += count
            passed += ok
            per_company.append((slug, (count - ok) / count if count else 0.0, count, ok))

        worst = sorted((c for c in per_company if c[1] is not None), key=lambda c: -c[1])[:2]
        note = ", ".join(f"{s} {r * 100:.0f}%({n - p}/{n})" for s, r, n, p in worst)
        missing = [c[0] for c in per_company if c[1] is None]
        if missing:
            note += f"  [Area 없음: {','.join(missing)}]"
        rate = (total - passed) / max(total, 1) * 100
        print(
            f"{owner:6}{len(slugs):>4}{total:>7}{passed:>7}"
            f"{total - passed:>7}{rate:>7.0f}%   {note}"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
