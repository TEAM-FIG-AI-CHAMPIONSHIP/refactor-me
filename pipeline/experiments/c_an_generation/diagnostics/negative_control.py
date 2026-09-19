"""title 레이어를 껐을 때 quote 레이어 단독으로 오염을 잡아내는지 시험한다.

``#150`` 재현 스크립트 (4/5). ``measure_gate_false_positives.py``가
"title 레이어 탈락은 전부 오탐"을 보여주지만, 그것만으로는 quote 레이어가
원래 아무것도 못 잡는 것인지 구분되지 않는다. 그래서 정상 응답에 **일부러
오염을 주입**하고 title 레이어 OFF 상태에서 적발률을 잰다.

주입하는 오염 두 가지:
  - ``swap_article``  quote는 진짜, ``article_id``만 같은 회사의 다른 글로
  - ``fake_quote``    ``article_id``는 진짜, quote를 날조된 문장으로

로컬 응답 파일(``data/work/...``, gitignored)이 있어야 돌아간다.

사용법:
  python3 pipeline/experiments/c_an_generation/diagnostics/negative_control.py
"""

from __future__ import annotations

import copy
import json
import random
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

SEED = 42

# 코퍼스 어디에도 없는, 그럴듯하지만 날조된 문장
FAKE_QUOTES = (
    "Kafka 기반 이벤트 스트리밍으로 초당 100만 건을 처리했다",
    "Rust로 전면 재작성해 지연시간을 90% 줄였다",
    "GraphQL 페더레이션을 도입해 스키마를 통합했다",
)


def run(kind: str, by_name: dict, slug2name: dict) -> tuple[int, int]:
    """오염을 주입하고 (주입 수, 적발 수)를 돌려준다."""
    rng = random.Random(SEED)
    injected = caught = 0

    for path in sorted(RESPONSES_DIR.glob("*.json")):
        response = json.loads(path.read_text(encoding="utf-8"))
        slug = response.get("company", {}).get("slug") or path.stem.partition("__")[0]
        areas = areas_for_slug(slug, by_name, slug2name)
        if areas is None:
            continue

        corpus = [ev for area in areas for ev in area.get("evidence", [])]
        article_ids = [ev["article_id"] for ev in corpus]
        suggestions = response.get("suggestions", {})
        proposals = {
            "new": copy.deepcopy(suggestions.get("new", [])),
            "deep_dive": copy.deepcopy(suggestions.get("deepen", [])),
        }

        for section in proposals.values():
            for proposal in section:
                for ev in proposal.get("evidence") or []:
                    injected += 1
                    if kind == "swap_article":
                        others = [i for i in article_ids if i != ev.get("article_id")]
                        if others:
                            ev["article_id"] = rng.choice(others)
                    elif kind == "fake_quote":
                        ev["quote"] = rng.choice(FAKE_QUOTES)

        report = validate_proposals(proposals, corpus, min_title_overlap=0.0)
        caught += sum(
            1 for d in report["dropped_evidence"] if d["reason"] == "quote_not_grounded"
        )
    return injected, caught


def main() -> int:
    if not RESPONSES_DIR.exists() or not any(RESPONSES_DIR.glob("*.json")):
        print(f"응답 파일이 없습니다: {RESPONSES_DIR}", file=sys.stderr)
        print("담당자 스킬(c-an-{이름})을 먼저 실행하세요.", file=sys.stderr)
        return 1

    by_name = load_company_areas()
    slug2name = load_slug_to_name()

    print("title 레이어 OFF 상태에서 quote 레이어만으로 오염을 잡아내는가\n")
    cases = (
        ("swap_article", "article_id 바꿔치기 (인용은 진짜, 출처만 엉뚱)"),
        ("fake_quote", "quote 날조 (출처는 진짜, 문장은 가짜)"),
    )
    for kind, label in cases:
        injected, caught = run(kind, by_name, slug2name)
        rate = caught / max(injected, 1) * 100
        print(f"  {label}")
        print(f"    주입 {injected}개 → 적발 {caught}개 ({rate:.0f}%)\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
