"""content_contamination 테스트 — #145 manual_content 요약체 오염 탐지.

검증 축:
 - first_sentence: 문장 경계(.!?\\n) 기준 자르기, 경계 없으면 전체 반환
 - looks_like_summary: #145에서 실제 확인된 오염/정상 사례로 회귀 고정
 - contamination_ratio: 회사 단위 비율 계산, 빈 입력 처리
"""

from __future__ import annotations

from career_compass_pipeline.content_contamination import (
    SUMMARY_ENDINGS,
    contamination_ratio,
    first_sentence,
    looks_like_summary,
)

# ── first_sentence ────────────────────────────────────────────────────────────


def test_first_sentence_cuts_at_period() -> None:
    assert first_sentence("첫 문장입니다. 둘째 문장입니다.") == "첫 문장입니다."


def test_first_sentence_cuts_at_newline() -> None:
    assert first_sentence("첫 줄\n둘째 줄") == "첫 줄"


def test_first_sentence_cuts_at_question_mark() -> None:
    assert first_sentence("정말 그런가? 아니다.") == "정말 그런가?"


def test_first_sentence_no_boundary_returns_whole_string() -> None:
    assert first_sentence("마침표도 줄바꿈도 없는 문자열") == "마침표도 줄바꿈도 없는 문자열"


def test_first_sentence_strips_surrounding_whitespace() -> None:
    assert first_sentence("  앞뒤 공백.  뒷문장.") == "앞뒤 공백."


def test_first_sentence_empty_string() -> None:
    assert first_sentence("") == ""


def test_first_sentence_ignores_period_in_abbreviation() -> None:
    """PR #244 리뷰(ehlung) 재현 — Node.js 처럼 마침표 뒤에 공백이 없으면
    문장 경계로 보지 않는다."""
    content = "Node.js 기반 서버의 메모리 누수 대응 경험을 다룬다. 다음 문장."
    assert first_sentence(content) == "Node.js 기반 서버의 메모리 누수 대응 경험을 다룬다."


# ── looks_like_summary: #145에서 실제 확인된 오염 사례 ─────────────────────────


def test_hancom_02_contaminated_example_flagged() -> None:
    """#145 재현 사례 그대로 — 실제로 탐지됐어야 하는 문장."""
    content = (
        "서론에서는 HWPX 파싱 전체 흐름을 정리한다. "
        "문서는 Document→Section→Para 구조로 모델링하고 각 요소를 파싱한다."
    )
    # 첫 문장("서론에서는...정리한다.")이 오염 어미로 끝남
    assert looks_like_summary(content) is True


def test_kt_cloud_style_summary_flagged() -> None:
    """#145: kt cloud 캐시 90%가 이 패턴("~을 다룬다.")으로 시작."""
    content = "리소스를 여러 AZ에 분산하고 장애 전환을 함께 고려하는 Multi-AZ 설계와 운영 경험을 다룬다."
    assert looks_like_summary(content) is True


def test_kt_cloud_summarize_case_flagged() -> None:
    content = "재해 범위와 RTO·RPO 요구에 따라 Multi-AZ와 Multi-Region을 구분해 적용하는 DR 전략을 정리한다."
    assert looks_like_summary(content) is True


def test_genuine_body_text_not_flagged() -> None:
    """#145: 오염 없다고 확인된 회사(GS리테일 등)와 같은, 1인칭·구체적 서술."""
    content = (
        "안녕하세요, GS리테일 개발팀입니다. 저희는 최근 주문 시스템을 "
        "이벤트 기반 아키텍처로 전환하는 작업을 진행했습니다."
    )
    assert looks_like_summary(content) is False


def test_all_summary_endings_are_flagged() -> None:
    for ending in SUMMARY_ENDINGS:
        content = f"이 글은 특정 주제를 {ending}"
        assert looks_like_summary(content) is True, f"{ending!r} 이 안 잡힘"


def test_ending_mid_sentence_not_first_sentence_ignored() -> None:
    """오염 어미가 첫 문장이 아니라 이후 문장에만 있으면 안 잡아야 한다."""
    content = "이 글은 재고 시스템을 직접 구현한 경험을 씁니다. 이후 배포 과정도 다룬다."
    assert looks_like_summary(content) is False


def test_similar_but_not_exact_ending_not_flagged() -> None:
    """어미가 비슷해도 정확히 일치하지 않으면(예: 다뤘다 vs 다룬다) 안 잡는다."""
    content = "지난 스프린트에서 있었던 일들을 다뤘다."
    assert looks_like_summary(content) is False


def test_empty_content_not_flagged() -> None:
    assert looks_like_summary("") is False


# ── contamination_ratio ────────────────────────────────────────────────────────


def test_contamination_ratio_all_clean() -> None:
    contents = ["저는 이렇게 만들었습니다.", "직접 구현한 코드는 다음과 같습니다."]
    assert contamination_ratio(contents) == 0.0


def test_contamination_ratio_all_contaminated() -> None:
    contents = ["이 글은 배포 과정을 다룬다.", "이 글은 장애 사례를 정리한다."]
    assert contamination_ratio(contents) == 1.0


def test_contamination_ratio_mixed() -> None:
    contents = [
        "직접 겪은 장애를 설명합니다.",  # 오염 아님 ("설명한다"가 아니라 "설명합니다"라 어미가 안 맞음)
        "이 글은 장애 대응 과정을 다룬다.",  # 오염
        "이 사례는 성능 개선을 분석한다.",  # 오염
        "저희 팀이 실제로 구현한 내용입니다.",  # 오염 아님
    ]
    assert contamination_ratio(contents) == 0.5


def test_contamination_ratio_empty_list() -> None:
    assert contamination_ratio([]) == 0.0


def test_contamination_ratio_matches_kt_cloud_reported_rate() -> None:
    """#145에 보고된 kt cloud 비율(102/113 ≈ 90%)과 같은 크기로 계산되는지 확인."""
    contaminated = ["이 사례는 무언가를 다룬다."] * 102
    clean = ["직접 겪은 일을 서술합니다."] * 11
    ratio = contamination_ratio(contaminated + clean)
    assert round(ratio, 4) == round(102 / 113, 4)
