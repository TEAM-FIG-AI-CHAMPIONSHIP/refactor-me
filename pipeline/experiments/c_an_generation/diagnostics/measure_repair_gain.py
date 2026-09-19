"""title을 복구했을 때 게이트 통과율이 얼마나 오르는지 잰다.

``#150`` 재현 스크립트 (5/5). "코퍼스 title을 고치면 해결되는가"를
확인하기 위한 것이고, 결론은 **거의 오르지 않는다**이다 — 탈락의 주원인이
손상이 아니라 의역 불일치라서.

  - 인코딩 깨짐: 실제로 되돌려 재검증한다 (정확한 수치).
    단 원본 바이트가 유실된 경우가 많아 U+FFFD가 남는다.
  - 라벨+본문 이어붙기: 원본 제목이 코퍼스에 없어 실측이 불가능하므로,
    정상 title의 통과율을 기준선으로 삼아 기대값을 추정한다.

사용법:
  python3 pipeline/experiments/c_an_generation/diagnostics/measure_repair_gain.py
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "pipeline" / "src"))

from _common import LABEL_PREFIX_RE, MOJIBAKE_RE, load_all_evidence  # noqa: E402
from career_compass_pipeline.proposal_validator import is_engineering_focus_valid  # noqa: E402

HANGUL_RE = re.compile(r"[가-힣]")
REPLACEMENT_CHAR = "�"


def demojibake(title: str) -> str | None:
    """latin-1 오디코딩을 되돌린다. 유실된 바이트는 U+FFFD로 남는다."""
    fixed = title.encode("latin-1", errors="replace").decode("utf-8", errors="replace")
    return fixed if HANGUL_RE.search(fixed) else None


def main() -> int:
    evidence = load_all_evidence()
    failing = [ev for ev in evidence.values() if not is_engineering_focus_valid(ev)]
    mojibake = [ev for ev in failing if MOJIBAKE_RE.search(ev.get("title") or "")]
    broken = [
        ev
        for ev in failing
        if not MOJIBAKE_RE.search(ev.get("title") or "")
        and LABEL_PREFIX_RE.match(ev.get("title") or "")
    ]
    clean = [
        ev
        for ev in evidence.values()
        if not MOJIBAKE_RE.search(ev.get("title") or "")
        and not LABEL_PREFIX_RE.match(ev.get("title") or "")
    ]
    clean_pass = sum(1 for ev in clean if is_engineering_focus_valid(ev))

    print("① 인코딩 깨짐 — 실제 복구 후 재검증")
    recovered = lossy = repaired_pass = 0
    for ev in mojibake:
        fixed = demojibake(ev.get("title") or "")
        if fixed is None:
            continue
        recovered += 1
        if REPLACEMENT_CHAR in fixed:
            lossy += 1
        if is_engineering_focus_valid({**ev, "title": fixed}):
            repaired_pass += 1
    print(
        f"   대상 {len(mojibake)}개 → 한글 복원 {recovered}개 "
        f"(그 중 {lossy}개는 글자 유실 잔존) → 게이트 통과 {repaired_pass}개"
    )
    if mojibake:
        sample = mojibake[0]
        print(f"   예: {(sample.get('title') or '')[:42]}")
        print(f"    →  {demojibake(sample.get('title') or '')}")
        print(
            "   → 변환으로는 원복 불가. Area 카탈로그 재생성이 필요하다 "
            "(#146에서 원인은 수정됨)."
        )

    baseline = clean_pass / max(len(clean), 1)
    estimate = round(len(broken) * baseline)
    print("\n② 라벨 + 본문 이어붙기 — 추정 (원본 제목이 없어 실측 불가)")
    print(f"   대상 {len(broken)}개")
    print(f"   정상 title 기준선: {clean_pass}/{len(clean)} = {baseline * 100:.0f}% 통과")
    print(f"   → 완벽 복구 시 기대값 약 {estimate}개 통과")

    current = len(evidence) - len(failing)
    projected = current + repaired_pass + estimate
    total = len(evidence)
    print("\n③ 종합")
    print(f"   현재       : {current}/{total} ({current / total * 100:.0f}%) 통과")
    print(f"   복구 후 추정 : {projected}/{total} ({projected / total * 100:.0f}%) 통과")
    print(
        f"   → 여전히 {total - projected}개({(total - projected) / total * 100:.0f}%)가 탈락. "
        "대부분 '의역 불일치'이므로 title 복구는 근본 해결이 아니다."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
