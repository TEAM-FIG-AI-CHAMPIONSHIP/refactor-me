"""제안 카드 문구의 형식 기준(`docs/suggestion-wording.md`)을 코드로 봅니다(#252).

게시본 624장을 이 기준으로 다시 쓴 뒤(#252 할 일 2), 새로 만드는 카드도 같은
기준을 지키게 생성 검증(``import_responses``)과 게시 검증(``validate_analysis``)이
이 모듈을 씁니다. 다시 쓰기 때의 전후 비교 검사(``plain_wording/wording_checks.py``)와
달리 **카드 한 장만** 봅니다 — 새 카드에는 견줄 원문이 없습니다.

코드로 가를 수 있는 모양만 봅니다.

- **오류** — 제목 칸(``title`` · ``from`` · ``to``)의 끝맺음 · 괄호, 끝 마침표
- **경고** — 제목 칸의 snake_case 이름, ``to`` 의 쉼표 덩어리가 셋 이상

"구현 목표에 있는 수단만 덜어 내기" · "남기는 말을 바꿔 말하지 않기" 는 한국어
판단이라 여기서 보지 않습니다. 갱신 PR 을 만들 때 Claude Code 세션의 다시 쓰기
(``plain_wording/README.md``)가 맡습니다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

# 칸마다 끝맺음. 신규 제목은 `~만들기` · `~하기`, 심화 출발점은 `~봤다면`, 심화
# 목표는 `~하기` 입니다. 신규 제목을 "기" 하나로 보는 이유는 `~만들기` · `~하기` ·
# `~짜기` · `~줄이기` 가 모두 할 일로 읽혀서입니다.
HEADING_ENDINGS: dict[str, str] = {"title": "기", "from": "봤다면", "to": "기"}

HEADING_FIELDS: dict[str, tuple[str, ...]] = {"new": ("title",), "deepen": ("from", "to")}

# 화면 칸에서 경고하는 식별자는 snake_case 뿐입니다. `useEffect` 처럼 그 직무
# 개발자가 아는 이름은 그대로 두는 것이 원칙이라, 모양만 보고 가를 수 있는 것은
# 설정 키 · 컬럼 이름 같은 snake_case 입니다. `created_at` 처럼 취업 준비자가 써
# 봤을 이름도 있어 오류가 아니라 경고입니다.
IDENTIFIER_RE = re.compile(r"\b[a-z][a-z0-9]*_[a-z0-9_]+\b")

# 덩어리를 가르는 쉼표. 숫자 나열(`0.5, 0.7, 0.85`)의 쉼표는 세지 않습니다. 이름
# 나열(`A와 B, C를`)은 모양으로 못 가려 함께 세므로 오류가 아니라 경고입니다.
CHUNK_COMMA_RE = re.compile(r"(?<!\d), ")
MAX_TO_CHUNKS = 2


def strip_trailing_period(text: str) -> str:
    """화면 칸 끝의 마침표를 뗍니다. 디자인 시스템 규칙이라 고쳐도 뜻이 안 바뀝니다."""
    return text.rstrip().removesuffix(".").rstrip()


def wording_problems(kind: str, suggestion: Mapping[str, Any]) -> tuple[list[str], list[str]]:
    """카드 한 장의 ``(오류, 경고)``. ``kind`` 는 ``"new"`` 또는 ``"deepen"``."""
    errors: list[str] = []
    warnings: list[str] = []

    for field in HEADING_FIELDS[kind]:
        value = suggestion.get(field)
        if not isinstance(value, str) or not value:
            continue  # 비었는지는 호출부의 필수 필드 검사가 봅니다
        ending = HEADING_ENDINGS[field]
        if value.endswith("."):
            errors.append(f"{field} 끝 마침표")
        elif not value.endswith(ending):
            errors.append(f"{field} 끝맺음이 ~{ending} 가 아님: …{value[-12:]}")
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
