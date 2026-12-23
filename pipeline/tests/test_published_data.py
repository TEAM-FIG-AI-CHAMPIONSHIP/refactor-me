"""게시본(`data/published`) 전체가 만들 때의 검사를 지금 코드로도 통과하는지 봅니다(#339).

만들 때(`analysis_converter`)는 참조 무결성과 게시 게이트를 돌리지만, 게시본이
만들어진 뒤에는 CI 가 이 둘을 다시 보지 않았습니다. 그래서 게시본을 손으로
고치거나 검증 코드를 바꿨을 때 어긋나도 알 수 없었습니다.

`validate_analysis` 는 만들 때와 같은 설정(개수 하한 0)으로 부릅니다. 함수
기본값(신규 ≥2 · 심화 ≥3)으로 부르면 심화 제안이 2개인 정상 조합 10개가
걸립니다. 개수 기준은 `check_gate` 가 맡습니다(`analysis_converter` 모듈 설명).

상한은 갱신 상한(`REFRESH_MAX_SUGGESTIONS`)으로 봅니다. 갱신은 기존 카드를
그대로 두고 6장을 넘어 더하고, 화면이 묶음마다 4장만 보이고 접습니다(#274 · #286).
"""

from __future__ import annotations

import json
from pathlib import Path

from career_compass_pipeline.analysis_validation import (
    REFRESH_MAX_SUGGESTIONS,
    AnalysisValidationError,
    validate_analysis,
)
from career_compass_pipeline.publishing_gate import check_gate

ROOT = Path(__file__).resolve().parents[2]
PUBLISHED = ROOT / "data" / "published"


def _published_files() -> list[Path]:
    return sorted(PUBLISHED.glob("*/*.json"))


def test_published_files_exist() -> None:
    """경로가 바뀌어 아래 두 테스트가 빈 목록으로 통과하는 일을 막습니다."""
    assert _published_files()


def test_published_analyses_keep_reference_integrity() -> None:
    catalog = json.loads((ROOT / "data" / "experience.json").read_text(encoding="utf-8"))
    found = []
    for path in _published_files():
        analysis = json.loads(path.read_text(encoding="utf-8"))
        try:
            validate_analysis(
                analysis,
                catalog,
                min_new_suggestions=0,
                min_deepen_suggestions=0,
                max_new_suggestions=REFRESH_MAX_SUGGESTIONS,
                max_deepen_suggestions=REFRESH_MAX_SUGGESTIONS,
            )
        except AnalysisValidationError as exc:
            found.append(f"{path.parent.name}/{path.stem}: {exc}")
    assert found == []


def test_published_analyses_pass_publishing_gate() -> None:
    found = []
    for path in _published_files():
        result = check_gate(json.loads(path.read_text(encoding="utf-8")))
        if not result["publish"]:
            found.append(f"{path.parent.name}/{path.stem}: {result['reasons']}")
    assert found == []
