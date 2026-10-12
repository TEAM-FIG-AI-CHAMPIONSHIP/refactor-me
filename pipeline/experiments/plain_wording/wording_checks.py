"""제안 문구 쉬운 말 기준(`docs/suggestion-wording.md`)의 자동 검사.

다시 쓰기 결과를 원문과 견줘 **오류**(반드시 고쳐야 함)와 **경고**(사람이
볼 것)로 나눕니다. 길이는 목표라 경고, 내용이 빠지거나 새로 생기는 것은
오류입니다(문서의 "다시 쓸 때만 지키는 것").

**내용 검사는 영문 낱말과 숫자만 봅니다.** 한국어로만 적힌 동작이나 말(`서비스
쿼리`, `배치성`)이 빠지거나 새로 생겨도 오류가 나지 않습니다. "오류 0" 은 한국어
내용에 대해서는 아무것도 보장하지 않으므로, 원문과 견주는 사람 확인을 따로 합니다
(README "사람이 확인할 것").

같은 검사를 나중에 생성 검증에도 겁니다(#252 할 일 3). 그때 정식 모듈로
옮깁니다.
"""

from __future__ import annotations

import re
from typing import Any

# ── 기준 ──────────────────────────────────────────────────────────────────────

LIMITS = {"title": 40, "from": 40, "to": 60, "step": 60}

# 고치는 필드는 이것뿐이고, 카드의 나머지 필드는 전부 그대로여야 합니다. 고정 필드를
# 목록으로 적지 않습니다 — 나중에 카드에 필드가 생겨도 검사가 그대로 잡습니다.
WORDING_FIELDS = ("title", "from", "to", "body", "steps")
DISPLAY_FIELDS = ("title", "from", "to", "steps")

# 칸마다 끝맺음(문서의 "칸마다"). 어긋나면 경고입니다.
ENDINGS = {"title": "기", "from": "봤다면", "to": "기", "step": "다"}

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
PAREN_RE = re.compile(r"\([^()]*\)")
# `가중치 전달 설정(ForwardConfig)` 의 괄호 바로 앞 낱말(`설정`)과 괄호 안 이름.
GLOSS_RE = re.compile(r"([가-힣]+)\(([^()]+)\)")
# 괄호 뒤 조사. 괄호 앞 낱말의 받침에 맞춥니다 — `값(ETag)을`, `설정(ForwardConfig)이`.
PAREN_JOSA_RE = re.compile(
    r"([가-힣])\([^()]*\)(으로|로|을|를|이|가|은|는|과|와)(?=$|[^가-힣])"
)
JOSA_PAIRS = {"을": "를", "이": "가", "은": "는", "과": "와", "으로": "로"}


# ── 낱말 뽑기 ─────────────────────────────────────────────────────────────────


def tokens(text: str) -> set[str]:
    """영문 낱말(기술 이름 · 식별자)과 숫자. 비교는 대소문자를 가리지 않습니다."""
    names = NAME_RE.findall(text)
    rest = NAME_RE.sub(" ", text)
    return {t.lower() for t in names} | set(NUMBER_RE.findall(rest))


def _identifiers(text: str) -> list[str]:
    return IDENTIFIER_RE.findall(text)


def _paren_josa(text: str) -> list[str]:
    """괄호 뒤 조사가 괄호 앞 낱말의 받침과 어긋난 곳. ``["값(ETag)를 → 을"]``"""
    wrong = []
    for m in PAREN_JOSA_RE.finditer(text):
        coda = (ord(m.group(1)) - 0xAC00) % 28  # 0 은 받침 없음, 8 은 ㄹ
        josa = m.group(2)
        with_coda = next(k for k, v in JOSA_PAIRS.items() if josa in (k, v))
        # `으로` 만 ㄹ 받침 뒤에서도 `로` 입니다(`파일로`).
        no_coda = coda == 0 or (with_coda == "으로" and coda == 8)
        want = JOSA_PAIRS[with_coda] if no_coda else with_coda
        if josa != want:
            wrong.append(f"{m.group(0)} → {want}")
    return wrong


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
    for field in ("title", "from", "to"):
        value = after.get(field)
        if value and not value.endswith(ENDINGS[field]):
            warnings.append(f"{field} 끝맺음 (~{ENDINGS[field]}): …{value[-8:]}")
    for step in after.get("steps") or []:
        if not step.endswith(ENDINGS["step"]):
            warnings.append(f"step 끝맺음 (~{ENDINGS['step']}): …{step[-12:]}")
    if len(after.get("steps") or []) != len(before.get("steps") or []):
        warnings.append(
            f"steps 줄 수 {len(before.get('steps') or [])} → {len(after.get('steps') or [])}"
        )

    # 낱말 (경고)
    shown = display_text(after)
    # 괄호 안은 원래 이름을 남기라고 한 자리라(문서 원칙 1) 빼고 봅니다.
    if ids := _identifiers(PAREN_RE.sub("", shown)):
        warnings.append(f"화면 칸의 코드 식별자: {sorted(set(ids))}")
    if wrong := _paren_josa(shown):
        warnings.append(f"괄호 뒤 조사: {wrong}")
    full = card_text(after)
    if found := _plain_replacements(full):
        warnings.append(f"낯선 말: {found}")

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
    report["warnings"] = _glossary_conflicts(after)
    return report


def glossary(analysis: dict[str, Any]) -> dict[str, set[str]]:
    """조합 안에서 괄호 안 이름 → 그 앞에 붙은 낱말들.

    괄호 앞 말 전체가 아니라 **바로 앞 낱말**만 봅니다. 어디까지가 옮긴 말인지
    코드로는 못 가르지만, `기능 단위(Feature)` 와 `기능 묶음(Feature)` 처럼 갈린
    것은 마지막 낱말에서 드러납니다.
    """
    found: dict[str, set[str]] = {}
    for kind in ("new", "deepen"):
        for card in (analysis.get("suggestions") or {}).get(kind) or []:
            for m in GLOSS_RE.finditer(card_text(card)):
                found.setdefault(m.group(2), set()).add(m.group(1))
    return found


def _glossary_conflicts(analysis: dict[str, Any]) -> list[str]:
    """같은 원래 이름을 조합 안에서 다른 말로 옮긴 곳(문서 원칙 1).

    카드 한 장을 읽는 사람에게 `타깃 등록 상태(…)` 와 `준비 상태 확인(…)` 은 다른
    것으로 읽힙니다. 여럿이 나눠 쓰면 `body` 와 `steps` 사이에서 잘 갈립니다.
    """
    return [
        f"같은 이름에 다른 말: ({name}) ← {sorted(words)}"
        for name, words in sorted(glossary(analysis).items())
        if len(words) > 1
    ]


def has_errors(report: dict[str, Any]) -> bool:
    return bool(report["errors"]) or any(c["errors"] for c in report["cards"].values())
