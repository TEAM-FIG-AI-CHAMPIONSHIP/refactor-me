"""코퍼스 ``title`` 품질과 engineering_focus 게이트 탈락을 원인별로 분류한다.

``#150`` 재현 스크립트 (1/5). ``is_engineering_focus_valid``가 근거를
떨어뜨리는 이유를 네 갈래로 나눠 회사별로 집계한다:

  - ``title_broken``   라벨 접두("blog ", "Tech ") + 본문 서두가 제목에 섞임
  - ``mojibake``       UTF-8을 latin-1로 오디코딩 (#146에서 원인은 수정됨)
  - ``title_english``  영문 제목 vs 한글 요약 — 토큰 겹침이 구조적으로 0
  - ``lexical_mismatch`` 제목·요약 모두 정상인데 의역이라 임계값 미달

사용법:
  python3 pipeline/experiments/c_an_generation/diagnostics/audit_corpus_titles.py
"""

from __future__ import annotations

import collections
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "pipeline" / "src"))

from _common import (  # noqa: E402
    LABEL_PREFIX_RE,
    MOJIBAKE_RE,
    dedup_evidence,
    load_company_areas,
)
from career_compass_pipeline.proposal_validator import (  # noqa: E402
    _overlap_ratio,
    _tokenize,
    is_engineering_focus_valid,
)

COLUMNS = ("pass", "title_broken", "mojibake", "title_english", "lexical_mismatch")
HEADERS = {
    "pass": "통과",
    "title_broken": "손상",
    "mojibake": "인코딩",
    "title_english": "영문",
    "lexical_mismatch": "의역",
}


def classify(ev: dict) -> str:
    """게이트를 통과하지 못한 이유를 원인별로 가른다."""
    title: str = ev.get("title", "") or ""
    if is_engineering_focus_valid(ev):
        return "pass"
    if MOJIBAKE_RE.search(title):
        return "mojibake"
    # 라벨 접두거나, 실제 제목일 수 없는 길이면 본문이 섞인 것
    if LABEL_PREFIX_RE.match(title) or len(title) > 150:
        return "title_broken"
    if not re.search(r"[가-힣]", title):
        return "title_english"
    return "lexical_mismatch"


def main() -> int:
    by_name = load_company_areas()
    if not by_name:
        print("Area 카탈로그를 찾지 못했습니다. data/research/ 를 확인하세요.", file=sys.stderr)
        return 1

    per_company = {
        name: dedup_evidence(company.get("areas", [])) for name, company in by_name.items()
    }
    total: collections.Counter = collections.Counter()

    print(f"{'company':26}" + "".join(f"{HEADERS[c]:>7}" for c in COLUMNS) + f"{'계':>6}")
    print("-" * 68)
    ranked = sorted(
        per_company.items(),
        key=lambda kv: -sum(1 for v in kv[1].values() if classify(v) != "pass")
        / max(len(kv[1]), 1),
    )
    for name, evidence in ranked:
        counts = collections.Counter(classify(v) for v in evidence.values())
        total.update(counts)
        print(f"{name:26}" + "".join(f"{counts[c]:>7}" for c in COLUMNS) + f"{len(evidence):>6}")

    grand = sum(total.values())
    print("-" * 68)
    print(f"{'TOTAL':26}" + "".join(f"{total[c]:>7}" for c in COLUMNS) + f"{grand:>6}")
    dropped = grand - total["pass"]
    print(f"\n게이트 탈락: {dropped}/{grand} ({dropped / grand * 100:.0f}%)")

    samples = [
        ("title_broken", "라벨 + 본문 이어붙기"),
        ("mojibake", "인코딩 깨짐"),
        ("title_english", "영문 제목 vs 한글 요약"),
    ]
    for kind, label in samples:
        print(f"\n=== {label} ===")
        shown = 0
        for evidence in per_company.values():
            for ev in evidence.values():
                if classify(ev) != kind or shown >= 2:
                    continue
                shown += 1
                ratio = _overlap_ratio(
                    _tokenize(ev.get("title", "")), ev.get("engineering_focus", "")
                )
                print(f"  ratio {ratio:.2f}  url  : {ev.get('url')}")
                print(f"              title: {(ev.get('title') or '')[:95]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
