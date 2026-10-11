"""grounding 테스트 — #241 요약↔원문 근거 판정."""

from __future__ import annotations

from career_compass_pipeline.grounding import (
    GROUNDING_THRESHOLD,
    MIN_HANGUL_RATIO,
    bigrams,
    grounding_score,
    hangul_ratio,
    is_grounded,
)

# ── bigrams ──────────────────────────────────────────────────────────────────


def test_bigrams_basic() -> None:
    assert bigrams("가나다") == {"가나", "나다"}


def test_bigrams_strips_punctuation_and_whitespace() -> None:
    assert bigrams("가나 다!") == {"가나", "나다"}


def test_bigrams_single_char_is_empty() -> None:
    assert bigrams("가") == set()


def test_bigrams_empty_string() -> None:
    assert bigrams("") == set()


# ── hangul_ratio ─────────────────────────────────────────────────────────────


def test_hangul_ratio_all_korean() -> None:
    assert hangul_ratio("안녕하세요") == 1.0


def test_hangul_ratio_all_english() -> None:
    assert hangul_ratio("Hello World") == 0.0


def test_hangul_ratio_mixed() -> None:
    # "가나AB" -> 공백 없음, 한글 2 / 전체 4
    assert hangul_ratio("가나AB") == 0.5


def test_hangul_ratio_ignores_whitespace() -> None:
    assert hangul_ratio("가 나 다") == 1.0


def test_hangul_ratio_empty_string() -> None:
    assert hangul_ratio("") == 0.0


# ── grounding_score ──────────────────────────────────────────────────────────


def test_grounding_score_summary_fully_contained() -> None:
    summary = "메모리 누수 대응 경험"
    content = "이번 글에서는 메모리 누수 대응 경험을 자세히 다룹니다. " * 20
    assert grounding_score(summary, content) == 1.0


def test_grounding_score_no_overlap() -> None:
    assert grounding_score("완전히 다른 내용", "전혀 겹치지 않는 글자들만 있음") < 0.3


def test_grounding_score_empty_summary() -> None:
    assert grounding_score("", "아무 내용") == 0.0


def test_grounding_score_asymmetric_length_does_not_collapse_score() -> None:
    """요약(짧음) vs 원문(김)이라도 포함되면 점수가 깔리지 않는다 — 대칭
    Jaccard였다면 원문 길이 때문에 점수가 작아졌을 상황."""
    summary = "쿠버네티스 마이그레이션 과정을 다룬다"
    content = summary + " " + ("관련 없는 다른 문장입니다. " * 100)
    assert grounding_score(summary, content) == 1.0


# ── is_grounded ──────────────────────────────────────────────────────────────


def test_is_grounded_true_above_threshold() -> None:
    summary = "메모리 누수 대응 경험"
    content = "이번 글에서는 메모리 누수 대응 경험을 자세히 다룹니다."
    assert is_grounded(summary, content) is True


def test_is_grounded_false_below_threshold() -> None:
    summary = "메모리 누수 대응 경험을 자세히 소개합니다"
    content = "전혀 다른 주제의 글입니다. 겹치는 부분이 거의 없습니다."
    assert is_grounded(summary, content) is False


def test_is_grounded_none_for_non_korean_content() -> None:
    summary = "메모리 누수 대응 경험을 다룬다"
    content = "This article is written entirely in English about memory leaks."
    assert is_grounded(summary, content) is None


# ehlung·meteorqz6 리뷰(PR #247) — 코드·명령어·해시태그가 많은 정상적인
# 한국어 기술 글(한글 비중 약 0.058, kt-cloud 실제 사례와 비슷한 구성)이
# MIN_HANGUL_RATIO 때문에 non_korean(None)으로 잘못 빠지면 안 된다.
_CODE_HEAVY_KOREAN_CONTENT = (
    "#Kubernetes #GatewayAPI #Policy #ClientSettingsPolicy #BackendTLSPolicy "
    "#ArgoCD #FluxCD #GitOps #HelmRelease\n"
    + (
        "apiVersion: gateway.networking.k8s.io/v1\n"
        "kind: HTTPRoute\n"
        "metadata:\n"
        "  name: example-route\n"
        "spec:\n"
        "  parentRefs:\n"
        "    - name: example-gateway\n"
        "  rules:\n"
        "    - matches:\n"
        "        - path:\n"
        "            type: PathPrefix\n"
        "            value: /foo\n"
    )
    * 5
    + "안녕하세요. 이번 글에서는 Kubernetes 클러스터의 Gateway API 정책 적용 "
    "경험을 공유합니다. 실제 운영 환경에 적용하면서 겪은 여러 문제와 해결 "
    "과정을 정리했습니다."
)


def test_code_heavy_korean_content_is_not_non_korean() -> None:
    ratio = hangul_ratio(_CODE_HEAVY_KOREAN_CONTENT)
    assert 0.04 < ratio < 0.3, f"fixture ratio {ratio} 가 검증하려는 구간 밖입니다"
    assert is_grounded("Kubernetes Gateway API 정책 적용 경험", _CODE_HEAVY_KOREAN_CONTENT) is not None


def test_is_grounded_custom_threshold() -> None:
    summary = "가나다라마바사"
    content = "가나다라 전혀 다른 내용"
    score = grounding_score(summary, content)
    assert is_grounded(summary, content, threshold=score + 0.01) is False
    assert is_grounded(summary, content, threshold=score) is True


def test_grounding_threshold_matches_calibration() -> None:
    assert GROUNDING_THRESHOLD == 0.56


def test_min_hangul_ratio_matches_calibration() -> None:
    assert MIN_HANGUL_RATIO == 0.04
