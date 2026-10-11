"""near_duplicates 테스트 — 본문 대신 위젯을 뽑은 글 가려내기 (#243 · #245).

검증 축:
 - content_tokens / jaccard: 2자 이상 토큰, 빈 입력
 - find_near_duplicates: 조금씩 다른 위젯끼리는 잡고, 서로 다른 글은 안 잡는다
 - references: 한 번만 나온 위젯을 이전 실행의 위젯과 대조해 잡는다
"""

from __future__ import annotations

from career_compass_pipeline.near_duplicates import (
    NEAR_DUPLICATE_THRESHOLD,
    content_tokens,
    find_near_duplicates,
    jaccard,
)

# 컴투스 "관련글" 위젯처럼, 페이지마다 자기 글만 빠지고 나머지 목록은 같은 블록
_RELATED = [
    "Hive Tech Summit 2026 준비 회고 컴투스플랫폼 첫 기술 세미나",
    "MMP와 게임 이벤트를 연결해 이용자 행동 확인하기",
    "게임 이용자의 재방문 흐름 리텐션으로 확인하기",
    "신규 유입 후 구매한 이용자 지금은 어떤 유저일까",
    "게임 매출에 기여한 이용자 확인하기",
    "서로 다른 통화로 발생한 매출 한눈에 보기",
    "게임 지표의 구성 비중을 원하는 기준으로 살펴보기",
    "콘텐츠 시작부터 완료까지 이용자 흐름 분석하기",
    "테스트 데이터를 걷어내고 실제 서비스 성과 분석하기",
    "주요 차원별 마케팅 성과 차이 확인하기",
]


def _widget(skip: int) -> str:
    return "관련글 " + " ".join(title for i, title in enumerate(_RELATED) if i != skip)


ARTICLE_A = (
    "Argo CD 로 여러 쿠버네티스 클러스터에 배포하는 GitOps 운영 전략을 정리했습니다. "
    "ApplicationSet 과 클러스터 제너레이터로 환경별 매니페스트를 나누고 동기화 정책을 다르게 둡니다."
)
ARTICLE_B = (
    "OWASP Top 10 을 기준으로 웹 애플리케이션 보안 점검표를 만들었습니다. "
    "인증 우회와 SQL 인젝션을 막는 입력 검증 규칙과 로그 마스킹 방식을 설명합니다."
)


def test_content_tokens_keeps_two_or_more_chars() -> None:
    assert content_tokens("a 가 Kafka 3.2 컨슈머") == frozenset({"Kafka", "컨슈머"})


def test_jaccard_empty_is_zero() -> None:
    assert jaccard(frozenset(), frozenset({"a"})) == 0.0


def test_threshold_is_between_measured_bands() -> None:
    """2026-10-09 실행: 위젯끼리 0.80 이상, 그다음 0.47, 정상 글 0.21 이하."""
    assert 0.47 < NEAR_DUPLICATE_THRESHOLD < 0.80


def test_slightly_different_widgets_are_flagged() -> None:
    contents = {"w1": _widget(0), "w2": _widget(1), "w3": _widget(2)}
    # 해시는 모두 다르지만 단어 집합은 거의 같다
    assert len(set(contents.values())) == 3
    assert find_near_duplicates(contents) == {"w1", "w2", "w3"}


def test_distinct_articles_are_not_flagged() -> None:
    assert find_near_duplicates({"a": ARTICLE_A, "b": ARTICLE_B}) == set()


def test_only_widgets_flagged_when_mixed() -> None:
    contents = {"a": ARTICLE_A, "w1": _widget(0), "b": ARTICLE_B, "w2": _widget(3)}
    assert find_near_duplicates(contents) == {"w1", "w2"}


def test_single_widget_needs_reference() -> None:
    """한 실행에서 한 번만 나온 위젯은 짝이 없어 못 잡는다 — 이전 실행 위젯과 대조하면 잡힌다."""
    contents = {"a": ARTICLE_A, "w": _widget(4)}
    assert find_near_duplicates(contents) == set()
    assert find_near_duplicates(contents, references=[_widget(5)]) == {"w"}


def test_reference_does_not_flag_real_article() -> None:
    assert find_near_duplicates({"a": ARTICLE_A}, references=[_widget(0)]) == set()


def test_empty_input() -> None:
    assert find_near_duplicates({}) == set()
