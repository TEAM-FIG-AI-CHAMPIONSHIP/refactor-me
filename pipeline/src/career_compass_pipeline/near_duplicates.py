"""본문 대신 사이드바 위젯 같은 공통 블록을 뽑은 글을 결정적으로 가려냅니다.

``trafilatura`` 는 본문 추출에 실패해도 300자만 넘으면 "성공" 으로 남깁니다. 컴투스
(``on.com2us.com``)에서는 기사 본문 대신 "관련글" 위젯이 뽑혔는데(#245), 위젯 내용이
페이지마다 조금씩 달라 ``content_hash`` 비교로는 겹치지 않았습니다(#243 리뷰).

그래서 본문의 단어 집합이 거의 같은지(Jaccard)로 봅니다. 같은 회사의 서로 다른 글은
본문이 거의 겹치지 않고, 위젯끼리는 대부분 겹칩니다. 2026-10-09 실행(33곳, 새 글
149건)에서 위젯끼리는 0.80~0.86, 그다음으로 높은 쌍이 0.47, 서로 다른 정상 글은
0.21 이하였습니다 — 그 사이인 0.6 을 기준으로 둡니다.

한 실행에서 한 번만 나온 위젯은 비교할 짝이 없습니다. 이전 실행에서 위젯으로 판정된
본문을 ``references`` 로 넘기면 그것과도 대조합니다(#243 B 리뷰 제안).

LLM 호출 없음, 결정적(deterministic) 문자열 비교.
"""

from __future__ import annotations

import itertools
import re
from collections.abc import Iterable

NEAR_DUPLICATE_THRESHOLD = 0.6

_TOKEN_RE = re.compile(r"[가-힣A-Za-z0-9]{2,}")


def content_tokens(content: str) -> frozenset[str]:
    """본문의 단어 집합(한글 · 영문 · 숫자 2자 이상)."""
    return frozenset(_TOKEN_RE.findall(content or ""))


def jaccard(a: frozenset[str], b: frozenset[str]) -> float:
    """두 단어 집합의 겹침 비율. 둘 중 하나라도 비어 있으면 0.0."""
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def find_near_duplicates(
    contents: dict[str, str],
    *,
    references: Iterable[str] = (),
    threshold: float = NEAR_DUPLICATE_THRESHOLD,
) -> set[str]:
    """본문이 서로(또는 ``references`` 중 하나와) 거의 같은 글의 id 를 돌려줍니다.

    Args:
        contents: ``article_id → 본문``. 같은 회사의 글만 넣습니다 — 회사가 다르면
            위젯도 다르고, 다른 회사 글끼리 비교할 이유가 없습니다.
        references: 이전 실행에서 위젯으로 판정된 본문들 (같은 회사).
        threshold: 이 값 이상 겹치면 거의 같은 것으로 봅니다.

    Returns:
        짝이 있는 글의 id 집합. 쌍의 양쪽이 모두 들어갑니다.
    """
    tokens = {aid: content_tokens(text) for aid, text in contents.items()}
    flagged: set[str] = set()
    for (a, ta), (b, tb) in itertools.combinations(tokens.items(), 2):
        if jaccard(ta, tb) >= threshold:
            flagged.update((a, b))
    reference_tokens = [content_tokens(text) for text in references]
    for aid, ta in tokens.items():
        if aid not in flagged and any(jaccard(ta, tr) >= threshold for tr in reference_tokens):
            flagged.add(aid)
    return flagged
