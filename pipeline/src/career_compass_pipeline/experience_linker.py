"""제안 항목에 경험 카탈로그 item id를 연결·검증합니다.

LLM이 생성한 ``NewSuggestion.coversItemIds`` / ``DeepenSuggestion.fromItemIds``
가 ``data/experience.json`` 의 실제 item id를 가리키는지 확인하고,
카탈로그에 없는 id를 제거합니다.

유효 id가 0개가 돼도 제안을 버리지 않습니다. 개인화 화면(#163)이 빈 배열을
"아직 빈 곳" 으로 읽어 그대로 그리기 때문입니다 — 버리면 그 조합이 게시
하한(신규 2 · 심화 3)에 걸려 페이지가 통째로 사라질 수 있습니다. 0개인
제안은 ``empty_new`` / ``empty_deepen`` 에 리포트용으로만 모입니다.

무효 id 제거는 그대로 합니다. ``analysis_validation`` 이 카탈로그에 없는
id를 참조 무결성 오류로 잡기 때문에, 여기서 안 지우면 생성기가 id 하나를
잘못 적은 것만으로 그 조합 전체가 게시에 실패합니다.

이 모듈은 결정적(deterministic)이며 LLM을 사용하지 않습니다.

기능명세 참조:
- F-06. 개인화 결과: ``coversItemIds``로 사용자 선택 경험과 신규 제안을 대조.
- F-07. 역매칭: ``fromItemIds``로 전제 경험과 회사 결과를 3단계로 분류.
"""

from __future__ import annotations

from typing import TypedDict

# ── 출력 타입 ──────────────────────────────────────────────────────────────────


class SuggestionValidationResult(TypedDict):
    """link_suggestions 반환값."""

    new: list[dict]
    """coversItemIds가 정제된 신규 제안 전량. 0개가 돼도 빠지지 않습니다."""

    deepen: list[dict]
    """fromItemIds가 정제된 심화 제안 전량. 0개가 돼도 빠지지 않습니다."""

    empty_new: list[dict]
    """유효 coversItemIds가 0개인 신규 제안. ``new`` 에도 그대로 들어 있고,
    이 목록은 리포트용입니다 — 생성 품질을 재는 숫자이지 드롭 목록이 아닙니다."""

    empty_deepen: list[dict]
    """유효 fromItemIds가 0개인 심화 제안. ``deepen`` 에도 그대로 들어 있습니다."""


# ── 핵심 함수 ──────────────────────────────────────────────────────────────────


def load_experience_ids(catalog: dict) -> set[str]:
    """experience.json에서 유효한 item id 집합을 추출합니다.

    ``levels`` 의 id는 포함하지 않습니다. 제안 연결에는 item id만 씁니다.

    Args:
        catalog: ``data/experience.json`` 전체를 파싱한 dict.

    Returns:
        모든 그룹의 item id를 모은 frozenset 수준의 set.
    """
    ids: set[str] = set()
    for group in catalog.get("groups", []):
        for item in group.get("items", []):
            item_id = item.get("id", "")
            if item_id:
                ids.add(item_id)
    return ids


def filter_experience_ids(ids: list[str], valid_ids: set[str]) -> list[str]:
    """카탈로그에 없는 item id를 제거합니다. 순서는 유지합니다.

    Args:
        ids: 검사할 id 목록.
        valid_ids: :func:`load_experience_ids` 로 추출한 유효 id 집합.

    Returns:
        카탈로그에 있는 id만 남긴 목록. 입력 순서를 보존합니다.
    """
    return [item_id for item_id in ids if item_id in valid_ids]


def link_new_suggestion(
    suggestion: dict,
    valid_ids: set[str],
) -> dict:
    """신규 제안의 ``coversItemIds`` 에서 카탈로그에 없는 id를 지웁니다.

    0개가 돼도 제안을 버리지 않습니다. 화면(``MyStages.tsx``)이 빈 배열을
    "아직 빈 곳" 으로 읽어 정상적으로 그리기 때문입니다 — 버리면 그 조합이
    게시 하한(신규 2개)에 걸려 페이지 전체가 사라질 수 있습니다.

    Args:
        suggestion: ``NewSuggestion`` dict. ``coversItemIds`` 키를 포함합니다.
        valid_ids: 카탈로그에서 추출한 유효 id 집합.

    Returns:
        ``coversItemIds`` 가 정제된 제안 dict.
    """
    raw: list[str] = suggestion.get("coversItemIds") or []
    return {**suggestion, "coversItemIds": filter_experience_ids(raw, valid_ids)}


def link_deepen_suggestion(
    suggestion: dict,
    valid_ids: set[str],
) -> dict:
    """심화 제안의 ``fromItemIds`` 에서 카탈로그에 없는 id를 지웁니다.

    ``link_new_suggestion`` 과 같은 이유로 0개가 돼도 버리지 않습니다.

    Args:
        suggestion: ``DeepenSuggestion`` dict. ``fromItemIds`` 키를 포함합니다.
        valid_ids: 카탈로그에서 추출한 유효 id 집합.

    Returns:
        ``fromItemIds`` 가 정제된 제안 dict.
    """
    raw: list[str] = suggestion.get("fromItemIds") or []
    return {**suggestion, "fromItemIds": filter_experience_ids(raw, valid_ids)}


def link_suggestions(
    suggestions: dict,
    catalog: dict,
) -> SuggestionValidationResult:
    """모든 제안의 경험 id를 카탈로그 기준으로 정제합니다.

    LLM이 출력한 신규/심화 제안 각각에 대해:

    - ``coversItemIds`` / ``fromItemIds`` 에서 카탈로그에 없는 id를 제거합니다.
    - 0개가 된 제안도 그대로 둡니다 (모듈 docstring 참고).

    **기능명세 참조**

    - F-06. 개인화 결과 — ``personalize.ts::stageForSuggestion`` 이 이 id들과
      사용자가 고른 경험을 대조해 제안을 세 칸으로 나눕니다.
    - F-07. 역매칭 — ``fromItemIds`` 로 전제 경험이 있는 심화 제안을 찾아
      회사들을 3단계(fit / step / far)로 분류합니다.

    Args:
        suggestions: ``{"new": [...], "deepen": [...]}`` 형태의 dict.
        catalog: ``data/experience.json`` 전체를 파싱한 dict.

    Returns:
        :class:`SuggestionValidationResult` — 정제된 제안 전량과, 그중 유효
        id가 0개인 것들의 리포트 목록.
    """
    valid_ids = load_experience_ids(catalog)

    linked_new = [link_new_suggestion(s, valid_ids) for s in suggestions.get("new", [])]
    linked_deepen = [
        link_deepen_suggestion(s, valid_ids) for s in suggestions.get("deepen", [])
    ]

    return SuggestionValidationResult(
        new=linked_new,
        deepen=linked_deepen,
        empty_new=[s for s in linked_new if not s["coversItemIds"]],
        empty_deepen=[s for s in linked_deepen if not s["fromItemIds"]],
    )
