"""요약(engineering_focus 등 한 문장 요약)이 원문에 근거하는지 측정합니다.

#240 23:00 회의 결정: quote가 아니라 **요약 전체 ↔ 원문**을 잽니다. quote는
engineering_focus에서 뽑으라고 프롬프트가 지시해서(export_prompts.py:137),
quote를 원문과 직접 대조하면 정상 제안도 대부분 떨어집니다.

측정 단위는 음절 bigram(글자 2개 묶음)입니다. 단어 단위로 보면 한국어
조사 때문에 겹침이 낮게 나와 기준이 왜곡됩니다(#150에서 제목↔요약 대조가
같은 이유로 실패한 전례). 척도는 대칭 Jaccard가 아니라 **포함률**(요약의
bigram 중 원문에도 있는 비율)입니다 — 요약은 짧고 원문은 길어서 대칭
Jaccard는 원문 쪽 분모가 커 전부 낮게 깔립니다.

``GROUNDING_THRESHOLD``(0.56)는 #241에서 자기 글(진짜 근거)과 대조군
(같은 회사 다른 글)의 포함률 분포를 재서 정했습니다 — 놓침 4.2% · 오탐
3.9%(쌍별 비교, 자기글 288 / 대조군 864, 시드 3개 합산, ``MIN_HANGUL_RATIO``
수정 반영). 처음엔 대조군을 3건 평균 내 0.52를 잡아 "오탐 0%"로 보였지만,
실제 채점은 쌍 하나씩이라 평균이 노이즈를 가려 과도하게 낙관적이었습니다
(ehlung 리뷰, PR #246). 재현: ``pipeline/experiments/
tech_blog_engineering_focus_29/scripts/calibrate_grounding_threshold.py``.

원문이 한국어가 아니면(업스테이지 등 영어·일본어 보도자료) 요약이 늘
한국어라 포함률이 구조적으로 낮습니다 — 요약 품질과 무관한 신호이므로
``is_grounded``는 이 경우 ``None``(측정 불가)을 돌려줍니다.

``MIN_HANGUL_RATIO``(0.04)는 처음 0.3으로 잡았다가 틀렸다는 게 드러나
고쳤습니다. 코드·명령어·해시태그가 많은 기술 글(Kubernetes·HWP 파싱
등)은 **한국어로 쓴 글이어도** 전체 글자 중 한글 비중이 0.3을 쉽게
밑돕니다 — 실제로 55건을 전수 조사해 보니 절반 가까이(27건)가 이렇게
잘못 걸린 정상 한국어 글이었습니다(#241 리뷰). 진짜 비한국어(업스테이지
등)는 한글 비중이 전부 0.024 이하였고, 그다음 값(코드 많은 한국어 글)은
0.0557부터였습니다. 그 사이 어디든 결과는 같지만(이 구간에 실제 글이
없음), 간격 가운데에 둬야 둘 다에서 여유가 같아서 0.04로 잡았습니다
(0.05는 한국어 쪽 끝에 너무 붙어 있다는 meteorqz6 리뷰, PR #247).
"""

from __future__ import annotations

import re

GROUNDING_THRESHOLD = 0.56
MIN_HANGUL_RATIO = 0.04

_NON_WORD_RE = re.compile(r"[^가-힣A-Za-z0-9]")
_HANGUL_RE = re.compile(r"[가-힣]")
_WHITESPACE_RE = re.compile(r"\s")


def bigrams(text: str) -> set[str]:
    """``text``의 음절 bigram(한글·영문·숫자만, 글자 2개 묶음) 집합."""
    cleaned = _NON_WORD_RE.sub("", text)
    return {cleaned[i : i + 2] for i in range(len(cleaned) - 1)}


def hangul_ratio(text: str) -> float:
    """공백을 뺀 전체 글자 중 한글 비율. 빈 문자열이면 0.0."""
    stripped = _WHITESPACE_RE.sub("", text)
    if not stripped:
        return 0.0
    return len(_HANGUL_RE.findall(stripped)) / len(stripped)


def grounding_score(summary: str, content: str) -> float:
    """``summary``의 bigram 중 ``content``에도 있는 비율 (포함률, 0.0~1.0).

    대칭 Jaccard가 아닙니다 — summary가 분모라 길이가 크게 다른 두 글을
    비교해도 왜곡되지 않습니다.
    """
    summary_bg = bigrams(summary)
    if not summary_bg:
        return 0.0
    return len(summary_bg & bigrams(content)) / len(summary_bg)


def is_grounded(
    summary: str,
    content: str,
    *,
    threshold: float = GROUNDING_THRESHOLD,
    min_hangul_ratio: float = MIN_HANGUL_RATIO,
) -> bool | None:
    """``summary``가 ``content``에 근거하는지. 측정할 수 없으면 ``None``.

    Returns:
        ``content``의 한글 비율이 ``min_hangul_ratio`` 미만이면 ``None``
        (비한국어 원문 — 요약은 늘 한국어라 측정 불가). 그 외엔
        ``grounding_score() >= threshold``.
    """
    if hangul_ratio(content) < min_hangul_ratio:
        return None
    return grounding_score(summary, content) >= threshold
