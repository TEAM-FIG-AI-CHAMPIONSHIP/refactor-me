"""제안 문구 쉬운 말 기준(`docs/suggestion-wording.md`)의 자동 검사.

다시 쓰기 결과를 원문과 견줘 **오류**(반드시 고쳐야 함)와 **경고**(사람이
볼 것)로 나눕니다. 길이는 목표라 경고, 내용이 빠지거나 새로 생기는 것은
오류입니다(문서의 "다시 쓸 때만 지키는 것").

같은 검사를 나중에 생성 검증에도 겁니다(#252 할 일 3). 그때 정식 모듈로
옮깁니다.
"""

from __future__ import annotations

import re
from typing import Any

# ── 기준 ──────────────────────────────────────────────────────────────────────

LIMITS = {"title": 40, "from": 40, "to": 60, "step": 60}

WORDING_FIELDS = ("title", "from", "to", "body", "steps")
DISPLAY_FIELDS = ("title", "from", "to", "steps")
FROZEN_FIELDS = (
    "id",
    "domainId",
    "evidenceIds",
    "coversItemIds",
    "fromItemIds",
    "juniorDemand",
)

# 흔한 약어 — 원문에 없었어도 새로 쓰면 오류가 아니라 경고입니다(`userId` → `사용자 ID`).
ALLOWED_ABBREVIATIONS = {
    "API", "DB", "SQL", "AI", "LLM", "JSON", "CSV", "PDF", "HTML", "CSS", "URL",
    "HTTP", "HTTPS", "UI", "CPU", "GPU", "ID", "CI", "PR", "SDK", "CLI", "README",
    "E2E", "REST", "SELECT", "INSERT", "UPDATE", "DELETE",
}

# 낯선 말(문서의 "낯선 말") — 남아 있으면 경고. 목록에 없는 말은 원칙 1로 판단합니다.
PLAIN_REPLACEMENTS = (
    "멱등", "하네스", "워크로드", "레이턴시", "스루풋", "적재", "이관", "인입", "체감",
)

NAME_RE = re.compile(r"[A-Za-z][A-Za-z0-9.+#/_-]*[A-Za-z0-9+#]|[A-Za-z]")
NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)*")
# 화면 칸에서 경고하는 식별자는 snake_case 뿐입니다. `useEffect` 처럼 그 직무
# 개발자가 아는 이름은 그대로 두는 것이 원칙이라(문서 원칙 1), 모양만 보고 가를
# 수 있는 것은 설정 키 · 컬럼 이름 같은 snake_case 입니다.
IDENTIFIER_RE = re.compile(r"\b[a-z][a-z0-9]*_[a-z0-9_]+\b")
SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


# ── 낱말 뽑기 ─────────────────────────────────────────────────────────────────


def tokens(text: str) -> set[str]:
    """영문 낱말(기술 이름 · 식별자)과 숫자. 비교는 대소문자를 가리지 않습니다."""
    names = NAME_RE.findall(text)
    rest = NAME_RE.sub(" ", text)
    return {t.lower() for t in names} | set(NUMBER_RE.findall(rest))


def _identifiers(text: str) -> list[str]:
    return IDENTIFIER_RE.findall(text)


def _plain_replacements(text: str) -> list[str]:
    # `파이프라인입니다` 의 `인입` 처럼 낱말 가운데 걸린 것은 세지 않습니다.
    return [
        w for w in PLAIN_REPLACEMENTS if re.search(rf"(?<![가-힣]){w}", text)
    ]


def display_text(card: dict[str, Any]) -> str:
    return " ".join(
        [card.get("title") or "", card.get("from") or "", card.get("to") or ""]
        + list(card.get("steps") or [])
    )


def card_text(card: dict[str, Any]) -> str:
    return display_text(card) + " " + (card.get("body") or "")


# ── 검사 ──────────────────────────────────────────────────────────────────────


def check_card(before: dict[str, Any], after: dict[str, Any]) -> dict[str, list[str]]:
    """카드 한 장의 전후를 견줍니다. ``{"errors": [...], "warnings": [...], "moved": [...]}``"""
    errors: list[str] = []
    warnings: list[str] = []
    moved: list[str] = []

    for field in FROZEN_FIELDS:
        if before.get(field) != after.get(field):
            errors.append(f"고치지 않는 필드가 바뀜: {field}")
    for field in WORDING_FIELDS:
        if (field in before) != (field in after):
            errors.append(f"필드가 생기거나 사라짐: {field}")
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

    # 빠진 것 — 화면 칸의 것은 화면 칸에, 아니면 body 에라도. body 의 것은 body 에.
    before_display = tokens(display_text(before))
    after_display = tokens(display_text(after))
    after_body = tokens(after.get("body") or "")
    for t in sorted(before_display - after_display):
        if t in after_body:
            moved.append(t)
        else:
            errors.append(f"화면 칸에서 사라짐: {t}")
    lost_body = tokens(before.get("body") or "") - after_body
    if lost_body:
        errors.append(f"body 에서 사라짐: {sorted(lost_body)}")

    # 길이 (경고)
    for field in ("title", "from", "to"):
        value = after.get(field)
        if value and len(value) > LIMITS[field]:
            warnings.append(f"{field} {len(value)}자 > {LIMITS[field]}")
    for step in after.get("steps") or []:
        if len(step) > LIMITS["step"]:
            warnings.append(f"step {len(step)}자 > {LIMITS['step']}: {step[:20]}…")
    for field in ("title", "from", "to"):
        if (after.get(field) or "").endswith("."):
            warnings.append(f"{field} 끝 마침표")
        if "(" in (after.get(field) or ""):
            warnings.append(f"{field} 괄호 (원래 이름은 steps 에서 붙입니다)")
    if any(step.endswith(".") for step in after.get("steps") or []):
        warnings.append("steps 끝 마침표")
    if len(after.get("steps") or []) != len(before.get("steps") or []):
        warnings.append(
            f"steps 줄 수 {len(before.get('steps') or [])} → {len(after.get('steps') or [])}"
        )

    # 낱말 (경고)
    shown = display_text(after)
    if ids := _identifiers(shown):
        warnings.append(f"화면 칸의 코드 식별자: {sorted(set(ids))}")
    full = card_text(after)
    if found := _plain_replacements(full):
        warnings.append(f"낯선 말: {found}")

    return {"errors": errors, "warnings": warnings, "moved": moved}


def check_analysis(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    """조합 하나. 카드 순서와 id 가 같아야 하고, 카드 밖은 하나도 바뀌면 안 됩니다."""
    report: dict[str, Any] = {"errors": [], "cards": {}}
    for key in before:
        if key != "suggestions" and before[key] != after.get(key):
            report["errors"].append(f"카드 밖 필드가 바뀜: {key}")
    for kind in ("new", "deepen"):
        b = before["suggestions"][kind]
        a = after["suggestions"][kind]
        if [s["id"] for s in b] != [s["id"] for s in a]:
            report["errors"].append(f"{kind} 카드 id · 순서가 다름")
            continue
        for sb, sa in zip(b, a):
            report["cards"][sb["id"]] = check_card(sb, sa)
    return report


def has_errors(report: dict[str, Any]) -> bool:
    return bool(report["errors"]) or any(c["errors"] for c in report["cards"].values())
