"""제안 문구 쉬운 말 기준(`docs/suggestion-wording.md`)의 자동 검사.

다시 쓰기 결과를 원문과 견줘 **오류**(반드시 고쳐야 함)와 **경고**(사람이
볼 것)로 나눕니다. 다시 쓰는 것은 제목 칸(`title` · `from` · `to`)뿐이고,
구현 목표(`steps`)와 `body` 는 원문 그대로입니다(구현 목표는 끝 마침표만 뗌). 글자
수는 보지 않습니다 — 길이를 맞추느라 말이 가벼워졌습니다.

**내용 검사는 영문 낱말과 숫자만 봅니다.** 한국어로만 적힌 동작이나 말(`서비스
쿼리`, `배치성`)이 빠지거나 새로 생겨도 오류가 나지 않습니다. "오류 0" 은 한국어
내용에 대해서는 아무것도 보장하지 않으므로, 원문과 견주는 사람 확인을 따로 합니다
(README "사람이 확인할 것").

새 카드에는 견줄 원문이 없어, 생성 검증은 카드 한 장의 모양만 보는 별도 모듈
(``career_compass_pipeline.suggestion_wording``)을 씁니다.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
# 끝맺음 · snake_case 기준은 생성 · 게시 검사와 한 곳에 둡니다 — 두 벌이면 한쪽만 고쳐져
# 다시 쓰기 검사와 게시 검사가 어긋납니다(#334 리뷰).
from career_compass_pipeline.suggestion_wording import (
    HEADING_ENDINGS as ENDINGS,
)
from career_compass_pipeline.suggestion_wording import (
    IDENTIFIER_RE,
    strip_trailing_period,
)

# ── 기준 ──────────────────────────────────────────────────────────────────────

# 고치는 필드는 이것뿐이고, 카드의 나머지 필드는 전부 그대로여야 합니다. 고정 필드를
# 목록으로 적지 않습니다 — 나중에 카드에 필드가 생겨도 검사가 그대로 잡습니다.
WORDING_FIELDS = ("title", "from", "to", "body", "steps")

HEADING_FIELDS = ("title", "from", "to")

# 칸마다 끝맺음(``ENDINGS``)은 여기서는 경고입니다. 게시본에 쓰기 전에는
# ``merge_rewrite`` 가 ``suggestion_wording`` 의 오류로 다시 봅니다.

# 흔한 약어 — 원문에 없었어도 새로 쓰면 오류가 아니라 경고입니다(`userId` → `사용자 ID`).
ALLOWED_ABBREVIATIONS = {
    "API", "DB", "SQL", "AI", "LLM", "JSON", "CSV", "PDF", "HTML", "CSS", "URL",
    "HTTP", "HTTPS", "UI", "CPU", "GPU", "ID", "CI", "PR", "SDK", "CLI", "README",
    "E2E", "REST", "SELECT", "INSERT", "UPDATE", "DELETE",
}

NAME_RE = re.compile(r"[A-Za-z][A-Za-z0-9.+#/_-]*[A-Za-z0-9+#]|[A-Za-z]")
# 숫자는 뒤 한 글자(단위)까지 묶습니다. `오후 2시` 의 `2` 가 구현 목표 `2~3장` 의
# `2` 와 겹쳐 "구현 목표에 맡김" 으로 넘어가지 않게 합니다. 조사까지 묶으면
# `2시에` · `2시` 가 갈려 오탐이 나서 한 글자만 봅니다.
#
# 숫자 바로 뒤의 조사는 묶지 않습니다(`18에서` → `18`, `3으로` → `3`). 묶으면 다시
# 쓰며 조사만 바뀌어도 "원문에 없던 숫자" 로 잡힙니다. `만` 은 게시본에서 늘
# 단위라(`10만 행`) 빼지 않습니다. `도` 는 지금 게시본에 숫자 뒤 0건이라 조사로
# 뺐는데, `30도` 같은 단위가 들어오면 여기서 다시 봐야 합니다.
NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)*(?:(?![에을를이가은는와과으로의도])[가-힣%])?")
SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


# ── 낱말 뽑기 ─────────────────────────────────────────────────────────────────


def tokens(text: str) -> set[str]:
    """영문 낱말(기술 이름 · 식별자)과 숫자. 비교는 대소문자를 가리지 않습니다."""
    names = NAME_RE.findall(text)
    rest = NAME_RE.sub(" ", text)
    return {t.lower() for t in names} | set(NUMBER_RE.findall(rest))


def _identifiers(text: str) -> list[str]:
    return IDENTIFIER_RE.findall(text)


def display_text(card: dict[str, Any]) -> str:
    return " ".join(
        [card.get("title") or "", card.get("from") or "", card.get("to") or ""]
        + list(card.get("steps") or [])
    )


def _heading_text(card: dict[str, Any]) -> str:
    return " ".join(card.get(field) or "" for field in HEADING_FIELDS)


def _plain_steps(card: dict[str, Any]) -> list[str]:
    """원문 구현 목표에서 끝 마침표만 뗀 것. 화면 칸에는 마침표를 찍지 않습니다."""
    return [strip_trailing_period(step) for step in card.get("steps") or []]


def card_text(card: dict[str, Any]) -> str:
    return display_text(card) + " " + (card.get("body") or "")


# ── 검사 ──────────────────────────────────────────────────────────────────────


def check_card(before: dict[str, Any], after: dict[str, Any]) -> dict[str, list[str]]:
    """카드 한 장의 전후를 견줍니다. ``{"errors": [...], "warnings": [...], "moved": [...]}``"""
    errors: list[str] = []
    warnings: list[str] = []
    moved: list[str] = []

    for field in sorted(set(before) ^ set(after)):
        errors.append(f"필드가 생기거나 사라짐: {field}")
    for field in sorted(set(before) & set(after) - set(WORDING_FIELDS)):
        if before[field] != after[field]:
            errors.append(f"고치지 않는 필드가 바뀜: {field}")
    for i, step in enumerate(after.get("steps") or []):
        if not step.strip():
            errors.append(f"빈 steps 줄: {i}")
    if len(set(after.get("steps") or [])) != len(after.get("steps") or []):
        errors.append("steps 에 같은 줄이 있음 (화면이 문구를 key 로 씀)")

    # 새 사실 — 원문 카드 어디에도 없던 영문 낱말 · 숫자
    original_all = tokens(card_text(before))
    new = tokens(card_text(after)) - original_all
    new_abbrev = {t for t in new if t.upper() in ALLOWED_ABBREVIATIONS}
    if new - new_abbrev:
        errors.append(f"원문에 없던 낱말 · 숫자: {sorted(new - new_abbrev)}")
    if new_abbrev:
        warnings.append(f"새로 쓴 약어: {sorted(new_abbrev)}")

    # 구현 목표는 원문 그대로 — 요구사항에 가까운 문장이라 줄이면 흐려집니다.
    if (after.get("steps") or []) != _plain_steps(before):
        errors.append("구현 목표를 고침 (원문 그대로 두고 끝 마침표만 뗍니다)")
    # body 는 화면에 나오지 않고, 다시 쓰면 제목 칸에서 겪은 문제(가벼운 말,
    # 쌓이는 이름)가 그대로 생겨 원문으로 둡니다.
    if (after.get("body") or "") != (before.get("body") or ""):
        errors.append("body 를 고침 (원문 그대로 둡니다)")

    # 제목 칸에서 덜어 낸 것 — 구현 목표에 그대로 있으면 덜어 내도 됩니다.
    # 구현 목표에 없으면 화면에서 사라지므로 사람이 봅니다. 오류로 막지 않습니다 —
    # `Two Track` · `swap` 처럼 화면에서 보고 빼는 게 낫다고 판단한 이름이 있습니다.
    before_heads = tokens(_heading_text(before))
    after_heads = tokens(_heading_text(after))
    after_steps = tokens(" ".join(after.get("steps") or []))
    after_body = tokens(after.get("body") or "")
    for t in sorted(before_heads - after_heads):
        if t in after_steps:
            moved.append(t)
        elif t in after_body:
            warnings.append(f"구현 목표에 없는 것을 제목 칸에서 덜어 냄: {t}")
        else:
            warnings.append(f"카드에서 사라짐 (구현 목표에도 body 에도 없음): {t}")
    lost_body = tokens(before.get("body") or "") - after_body
    if lost_body:
        errors.append(f"body 에서 사라짐: {sorted(lost_body)}")

    heads = _heading_text(after)
    for field in HEADING_FIELDS:
        value = after.get(field) or ""
        if value.endswith("."):
            warnings.append(f"{field} 끝 마침표")
        if "(" in value:
            warnings.append(f"{field} 괄호 (제목 칸은 괄호 없이 씁니다)")
        if value and not value.endswith(ENDINGS[field]):
            warnings.append(f"{field} 끝맺음 (~{ENDINGS[field]}): …{value[-8:]}")
    if ids := _identifiers(heads):
        warnings.append(f"제목 칸의 코드 식별자: {sorted(set(ids))}")

    return {"errors": errors, "warnings": warnings, "moved": moved}


def check_analysis(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    """조합 하나. 카드 순서와 id 가 같아야 하고, 카드 밖은 하나도 바뀌면 안 됩니다."""
    report: dict[str, Any] = {"errors": [], "warnings": [], "cards": {}}
    for key in sorted(set(before) | set(after)):
        if key != "suggestions" and before.get(key) != after.get(key):
            report["errors"].append(f"카드 밖 필드가 바뀜: {key}")
    before_s, after_s = before["suggestions"], after.get("suggestions") or {}
    for key in sorted(set(before_s) | set(after_s)):
        if key not in ("new", "deepen") and before_s.get(key) != after_s.get(key):
            report["errors"].append(f"카드 밖 필드가 바뀜: suggestions.{key}")
    for kind in ("new", "deepen"):
        b = before["suggestions"][kind]
        a = after_s.get(kind) or []
        if [s["id"] for s in b] != [s["id"] for s in a]:
            report["errors"].append(f"{kind} 카드 id · 순서가 다름")
            continue
        for sb, sa in zip(b, a):
            report["cards"][sb["id"]] = check_card(sb, sa)
    return report


def has_errors(report: dict[str, Any]) -> bool:
    return bool(report["errors"]) or any(c["errors"] for c in report["cards"].values())
