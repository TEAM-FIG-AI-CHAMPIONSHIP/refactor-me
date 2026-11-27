"""본문 추출이 "관련글" 영역을 본문으로 골랐는지 가립니다(#357).

컴투스 블로그는 글 아래에 다른 글을 소개하는 ``<article class="related-posts">`` 가
있습니다. trafilatura 는 ``<article>`` 태그를 본문으로 보기 쉬워서, 이 영역을 본문으로
뽑는 일이 있었습니다(11/27 컴투스 10건 중 7건, #245 의 그 사이드바).

관련글 영역을 미리 지우고 추출하면 이 문제는 풀리지만, 본문을 제대로 뽑던 글에서도
결과가 바뀝니다(컴투스 E2E 글은 본문 안 용어 상자가 빠졌습니다). 그래서 추출 결과가
실제로 관련글 영역의 글일 때만 다시 추출하도록, 그 판정만 여기에 둡니다. HTML 을
다루는 쪽은 수집 스크립트에 있습니다.

글자 그대로 대조하지 않고 낱말 단위로 봅니다. 영역 안에는 추출 결과에 없는 분류
표시("Tech")가 끼어 있고, 태그 목록은 추출 결과에서만 글머리표("- AI게임개발")가
붙어서, 글자 조각으로 대조하면 어긋납니다.
"""

from __future__ import annotations

import re

MIN_WORDS = 20
"""이보다 낱말이 적은 추출 결과는 우연히 겹칠 수 있어 판정하지 않습니다."""

MIN_SHARE = 0.9
"""추출 결과의 낱말 가운데 이 비율 이상이 관련글 영역에 있으면 관련글로 봅니다."""

_WORD = re.compile(r"\w{2,}")


def _words(text: str) -> set[str]:
    return set(_WORD.findall(text.lower()))


def extracted_from_related(content: str, related_texts: list[str]) -> bool:
    """추출한 본문의 낱말 대부분이 관련글 영역에 있으면 True."""
    words = _words(content)
    if len(words) < MIN_WORDS or not related_texts:
        return False
    related = _words(" ".join(related_texts))
    return len(words & related) / len(words) >= MIN_SHARE
