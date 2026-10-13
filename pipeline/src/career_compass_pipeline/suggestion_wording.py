"""제안 카드 문구의 형식 기준(`docs/suggestion-wording.md`)을 코드로 봅니다(#252).

게시본 624장을 이 기준으로 다시 쓴 뒤(#252 할 일 2), 새 카드도 같은 기준을 지키는지
이 모듈로 봅니다. 다시 쓰기 때의 전후 비교 검사(``plain_wording/wording_checks.py``)와
달리 **카드 한 장만** 봅니다 — 새 카드에는 견줄 원문이 없습니다. 끝맺음 · snake_case 의
기준은 이 모듈 하나에 두고 ``wording_checks`` 도 여기서 가져다 씁니다.

코드로 가를 수 있는 모양만 봅니다.

- **오류** — 제목 칸(``title`` · ``from`` · ``to``)의 끝맺음 · 괄호, 제목 칸 · ``steps`` 끝 마침표
- **경고** — 제목 칸의 snake_case 이름, ``to`` 의 쉼표 덩어리가 셋 이상

**오류가 있어도 생성이나 게시를 막지 않습니다.** 카드 한 장의 끝맺음 때문에 비싼 생성
응답이나 조합 전체의 게시를 버리면 잃는 것이 더 큽니다. 생성 응답을 가져올 때
(``import_responses``)와 게시본을 만들 때(``analysis_converter``)는 어느 카드가 틀렸는지
알리기만 합니다. 막는 자리는 둘입니다 — 다시 쓴 문구를 게시본에 쓸 때
(``merge_rewrite --apply``)와 게시본 테스트(``test_published_cards_have_no_wording_errors``).
그래서 갱신 PR 은 세션 다시 쓰기(``plain_wording/README.md``)를 거쳐야 CI 를 통과합니다.

"구현 목표에 있는 수단만 덜어 내기" · "남기는 말을 바꿔 말하지 않기" 는 한국어
판단이라 여기서 보지 않습니다. 그 세션 다시 쓰기가 맡습니다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

# 칸마다 끝맺음. 신규 제목은 `~만들기` · `~하기`, 심화 출발점은 `~봤다면`, 심화
# 목표는 `~하기` 입니다. 할 일 끝맺음은 `만들기` · `짜기` · `줄이기` · `재기` 처럼 동사가
# 너무 다양해 허용 목록으로 못 둡니다. 그래서 "기" 로 끝나는지 보고, "기" 로 끝나는
# 명사(아래 ``TOOL_NOUN_RE``)를 따로 거릅니다.
HEADING_ENDINGS: dict[str, str] = {"title": "기", "from": "봤다면", "to": "기"}

HEADING_FIELDS: dict[str, tuple[str, ...]] = {"new": ("title",), "deepen": ("from", "to")}

# "기" 로 끝나지만 할 일이 아니라 결과물 명사인 것 — `로그 수집기`, `SQL 생성기`. 규칙 14 가
# 막으려는 "명사로 끝내기" 의 전형입니다. 마지막 낱말만 봅니다. `주기` 는 `알려 주기` 같은
# 동사와 겹쳐 넣지 않았습니다. `동기` 는 `데이터 동기` · `비동기` 처럼 늘 명사입니다.
TOOL_NOUN_RE = re.compile(
    r"(수집|생성|분석|변환|요약|측정|채점|분류|추출|검출|탐지|감지|판별|예측|번역|교정|"
    r"실행|해석|계산|압축|감시|검사|검증|평가|중계|수신|송신|인식|합성|정렬|병합|추천|"
    r"검색|식별|동)기$"
)

# 화면 칸에서 경고하는 식별자는 snake_case 뿐입니다. `useEffect` 처럼 그 직무
# 개발자가 아는 이름은 그대로 두는 것이 원칙이라, 모양만 보고 가를 수 있는 것은
# 설정 키 · 컬럼 이름 같은 snake_case 입니다. `created_at` 처럼 취업 준비자가 써
# 봤을 이름도 있어 오류가 아니라 경고입니다.
#
# 경계를 `\b` 로 두지 않습니다. 파이썬 `re` 는 한글도 낱말 글자로 봐서, 조사가 붙은
# `slave_net_timeout을` 에서 끝 `\b` 가 서지 않아 못 잡습니다. 영숫자 · 밑줄만 경계로 봅니다.
IDENTIFIER_RE = re.compile(r"(?<![A-Za-z0-9_])[a-z][a-z0-9]*_[a-z0-9_]*[a-z0-9](?![A-Za-z0-9_])")

# 덩어리를 가르는 쉼표. 덩어리는 늘 한글 어미(`…만들고,` · `…적용해,`)로 끝나므로, 앞이
# 영문 · 숫자인 쉼표는 나열(`0.5, 0.7, 0.85` · `VLM, SLM`)로 보고 세지 않습니다. 한글 이름
# 나열(`A와 B, C를`)은 모양으로 못 가려 함께 세므로 오류가 아니라 경고입니다.
CHUNK_COMMA_RE = re.compile(r"(?<![A-Za-z0-9]), ")
MAX_TO_CHUNKS = 2

_TRAILING_RE = re.compile(r"[\s.]+$")


def strip_trailing_period(text: str) -> str:
    """화면 칸 끝의 공백과 마침표를 뗍니다(`…비교한다. ` · `…비교하기..`).

    디자인 시스템 규칙이라 고쳐도 뜻이 안 바뀝니다. 끝만 봅니다 — `Node.js` 는 그대로입니다.
    """
    return _TRAILING_RE.sub("", text)


def wording_problems(kind: str, suggestion: Mapping[str, Any]) -> tuple[list[str], list[str]]:
    """카드 한 장의 ``(오류, 경고)``. ``kind`` 는 ``"new"`` 또는 ``"deepen"``."""
    errors: list[str] = []
    warnings: list[str] = []

    for field in HEADING_FIELDS[kind]:
        value = suggestion.get(field)
        if not isinstance(value, str) or not value.strip():
            continue  # 비었는지는 호출부의 필수 필드 검사가 봅니다
        value = value.rstrip()
        ending = HEADING_ENDINGS[field]
        last_word = value.split()[-1]
        if value.endswith("."):
            errors.append(f"{field} 끝 마침표")
        elif not value.endswith(ending):
            errors.append(f"{field} 끝맺음이 ~{ending} 가 아님: …{value[-12:]}")
        elif ending == "기" and TOOL_NOUN_RE.search(last_word):
            errors.append(
                f"{field} 가 명사로 끝남(`… 만들기` · `…하기` 처럼 할 일로 끝냅니다): …{value[-12:]}"
            )
        if "(" in value or ")" in value:
            errors.append(f"{field} 괄호 (제목 칸은 괄호 없이 씁니다)")
        if ids := IDENTIFIER_RE.findall(value):
            warnings.append(f"{field} 의 snake_case 이름: {sorted(set(ids))}")

    to_text = suggestion.get("to")
    if kind == "deepen" and isinstance(to_text, str):
        chunks = len(CHUNK_COMMA_RE.findall(to_text)) + 1
        if chunks > MAX_TO_CHUNKS:
            warnings.append(f"to 쉼표 덩어리 {chunks}개 (둘까지)")

    steps = suggestion.get("steps")
    if isinstance(steps, list):
        for index, step in enumerate(steps):
            if isinstance(step, str) and step.rstrip().endswith("."):
                errors.append(f"steps[{index}] 끝 마침표")

    return errors, warnings


def card_label(kind: str, index: int, suggestion: Mapping[str, Any]) -> str:
    """알림에 붙일 카드 위치 — ``new[2] "…로그 수집기"`` · ``deepen[1]``.

    신규는 칸이 제목 하나라 제목 앞부분을 붙입니다. 심화는 칸이 둘(from · to)이라
    한쪽만 붙이면 다른 칸의 오류가 엉뚱한 문장에 붙어 보입니다. 메시지가 칸 이름과
    그 칸의 끝부분을 이미 적으므로 위치만 둡니다.
    """
    if kind != "new":
        return f"{kind}[{index}]"
    title = suggestion.get("title")
    text = title if isinstance(title, str) else ""
    head = text if len(text) <= 24 else "…" + text[-24:]
    return f'{kind}[{index}] "{head}"'


def analysis_wording_problems(analysis: Mapping[str, Any]) -> list[str]:
    """Analysis 하나의 문구 오류를 카드 위치와 함께 모읍니다. 경고는 넣지 않습니다."""
    found: list[str] = []
    suggestions = analysis.get("suggestions") or {}
    for kind in ("new", "deepen"):
        for index, card in enumerate(suggestions.get(kind) or []):
            errors, _ = wording_problems(kind, card)
            found += [f"{card_label(kind, index, card)}: {e}" for e in errors]
    return found
