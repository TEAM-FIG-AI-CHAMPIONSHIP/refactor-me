"""프로젝트 방향 제안의 근거 인용(quote)을 결정적 코드로 검증합니다.

LLM(2차 호출)이 생성한 제안 각각에는 근거 인용 목록이 붙어 있습니다.
이 모듈은 그 인용이 원본 문서에 실제로 존재하는지를 결정적으로 확인하고,
존재하지 않는 근거를 삭제합니다.

기능명세 참조:
  F-03. 프로젝트 방향 제안 (S3):
    "모든 제안에 근거 문서 강제 — 실제 문서에 없는 근거면 그 제안 자동 삭제"

``analysis_validation.py``(#4 이슈)와 역할이 다릅니다:
  - 이 모듈: 제안에 적힌 근거 인용이 원문 내용과 맞는지 → 틀리면 삭제
  - analysis_validation.py: 위 단계가 걸러내고 남긴 JSON의 참조 무결성 확인

----

입력 형식 (group1_areas.json 기준)
--------------------------------------
proposals 구조::

    {
      "new": [
        {
          "title": "...",
          "description": "...",
          "evidence": [
            {"article_id": "40ca85f39b5dc7ec", "quote": "실제 인용문..."}
          ]
        }
      ],
      "deep_dive": [...]   # 구조 동일
    }

corpus 구조 (area evidence 배열)::

    [
      {
        "article_id": "40ca85f39b5dc7ec",
        "title": "쏘카 디자인 시스템 2.0 개발기 2편",
        "engineering_focus": "디자인 시스템(쏘카프레임 2.0) ...",
        ...
      }
    ]

content_by_id (선택, gitignored)::

    {"40ca85f39b5dc7ec": "실제 본문 전체 텍스트"}

----

검증 레이어
-----------
1. **article_id 멤버십**: corpus에 없으면 즉시 삭제.
2. **engineering_focus 유효성**: title의 키워드가 engineering_focus에 포함되는지
   확인해 할루시네이션 여부를 1차 탐지합니다. 본문 없이도 동작합니다.
3. **quote 겹침**: quote의 핵심 어구가 engineering_focus (또는 로컬 content)에
   포함되지 않으면 삭제합니다.
4. **제안 단위 최소 근거**: 유효 근거가 0개가 된 제안은 드롭합니다.

겹침 계산
----------
텍스트를 공백·구두점으로 분리한 뒤 길이 ≥ 2인 토큰을 추출합니다.
한국어 복합어(예: "쏘카" ⊆ "쏘카프레임")는 부분 문자열 포함 여부로 판단합니다::

    겹침_비율 = |{t ∈ source_tokens | t ⊆ target_text}| / max(|source_tokens|, 1)

LLM 호출 없음, 결정적(deterministic) 후처리.
"""

from __future__ import annotations

import re
from typing import TypedDict

# ── 기본 임계값 ───────────────────────────────────────────────────────────────

# 스키마·판정 규칙 확정 전에는 보수적인(낮은) 임계값을 씁니다.
# 실제 데이터를 붙인 뒤 필요에 따라 높여야 합니다.
DEFAULT_MIN_TITLE_OVERLAP: float = 0.3
"""engineering_focus 유효성 판단 임계값 (title 키워드 겹침 비율)."""

DEFAULT_MIN_QUOTE_OVERLAP: float = 0.1
"""quote 겹침 판단 임계값 (quote 토큰 중 target_text에 포함되는 비율)."""

_TOKEN_SEP_RE = re.compile(r"[\s·,.()\[\]{}\-:;?!\"'<>|/\\]+")


# ── 출력 타입 ──────────────────────────────────────────────────────────────────


class DroppedEvidence(TypedDict):
    """삭제된 근거 인용 하나."""

    article_id: str
    quote: str
    reason: str
    """삭제 사유: "unknown_article_id" | "invalid_engineering_focus" | "quote_not_grounded"."""


class ProposalResult(TypedDict):
    """제안 하나의 검증 결과."""

    proposal: dict
    """유효한 근거만 남긴 제안 dict. 근거 0개면 드롭 대상."""

    dropped_evidence: list[DroppedEvidence]
    """삭제된 근거 인용 목록."""

    kept: bool
    """유효 근거가 1개 이상이면 True. False면 제안 전체가 드롭됩니다."""


class ValidationReport(TypedDict):
    """전체 검증 결과 리포트."""

    proposals: dict
    """유효한 제안만 남긴 proposals dict (new + deep_dive)."""

    dropped_proposals: list[dict]
    """근거가 0개가 돼 드롭된 제안 목록."""

    dropped_evidence: list[DroppedEvidence]
    """삭제된 근거 인용 전체 목록."""

    stats: dict[str, int]
    """집계: total_proposals, kept_proposals, dropped_proposals,
    total_evidence, kept_evidence, dropped_evidence."""


# ── 내부 유틸 ─────────────────────────────────────────────────────────────────


def _tokenize(text: str) -> list[str]:
    """텍스트를 공백·구두점으로 분리한 뒤 길이 ≥ 2인 토큰 목록을 반환합니다."""
    return [t for t in _TOKEN_SEP_RE.split(text) if len(t) >= 2]


def _overlap_ratio(source_tokens: list[str], target_text: str) -> float:
    """``source_tokens`` 중 ``target_text``에 부분 문자열로 포함되는 비율.

    한국어 복합어("쏘카" ⊆ "쏘카프레임")를 처리하기 위해 정확한 토큰 일치가
    아닌 부분 문자열 포함 여부로 판단합니다.

    Args:
        source_tokens: 대조 기준 토큰 목록.
        target_text: 원본 텍스트.

    Returns:
        0.0 ~ 1.0 사이의 겹침 비율.
    """
    if not source_tokens:
        return 0.0
    matched = sum(1 for t in source_tokens if t in target_text)
    return matched / len(source_tokens)


# ── 공개 헬퍼 함수 ────────────────────────────────────────────────────────────


def build_corpus_index(corpus: list[dict]) -> dict[str, dict]:
    """area evidence 배열에서 ``article_id → evidence_item`` 색인을 만듭니다.

    같은 ``article_id``가 여러 번 나오면 첫 번째만 유지합니다.

    Args:
        corpus: area evidence 항목 배열.
            각 항목에 ``article_id``, ``title``, ``engineering_focus`` 필드가 있어야 합니다.

    Returns:
        ``article_id → evidence_item`` dict.
    """
    index: dict[str, dict] = {}
    for item in corpus:
        aid: str = item.get("article_id", "")
        if aid and aid not in index:
            index[aid] = item
    return index


def is_engineering_focus_valid(
    ev: dict,
    *,
    min_title_overlap: float = DEFAULT_MIN_TITLE_OVERLAP,
) -> bool:
    """``engineering_focus``가 ``title``과 충분히 겹치는지 확인합니다.

    원본 본문 없이도 ``title`` 키워드 기반으로 할루시네이션을 탐지합니다.

    예) title="쏘카 디자인 시스템 2.0 개발기", engineering_focus="Kafka 기반 스트리밍..."
    → title 토큰("쏘카", "디자인", "시스템", ...) 중 engineering_focus에 하나도 없음
    → False (틀린 근거)

    Args:
        ev: ``title``과 ``engineering_focus`` 필드를 가진 evidence 항목.
        min_title_overlap: title 토큰 겹침 비율 하한. 기본값 0.3.

    Returns:
        겹침 비율이 임계값 이상이면 True.
    """
    title: str = ev.get("title", "")
    focus: str = ev.get("engineering_focus", "")
    # focus가 없으면 대조 불가 → 드롭
    if not focus:
        return False
    # title이 없으면 검증할 기준이 없으므로 통과(드롭하지 않음)
    if not title:
        return True
    title_tokens = _tokenize(title)
    return _overlap_ratio(title_tokens, focus) >= min_title_overlap


def is_quote_grounded(
    quote: str,
    article_id: str,
    corpus_index: dict[str, dict],
    content_by_id: dict[str, str] | None = None,
    *,
    min_quote_overlap: float = DEFAULT_MIN_QUOTE_OVERLAP,
) -> bool:
    """``quote``가 원본 문서에 존재하는지 확인합니다.

    로컬 ``content_by_id``가 있으면 전체 본문을, 없으면 ``engineering_focus``를
    대조 텍스트로 사용합니다.

    Args:
        quote: 검증할 인용문.
        article_id: 이 인용문의 출처 article_id.
        corpus_index: :func:`build_corpus_index` 로 만든 색인.
        content_by_id: ``article_id → 본문`` 매핑 (gitignored 로컬 파일).
        min_quote_overlap: quote 토큰 겹침 비율 하한. 기본값 0.1.

    Returns:
        겹침 비율이 임계값 이상이면 True.
    """
    if not quote:
        return False

    ev = corpus_index.get(article_id)
    if ev is None:
        return False

    # 로컬 본문 우선, 없으면 engineering_focus 사용
    if content_by_id and article_id in content_by_id:
        target_text = content_by_id[article_id]
    else:
        target_text = ev.get("engineering_focus", "")

    if not target_text:
        return False

    quote_tokens = _tokenize(quote)
    return _overlap_ratio(quote_tokens, target_text) >= min_quote_overlap


# ── 핵심 검증 함수 ────────────────────────────────────────────────────────────


def validate_proposal(
    proposal: dict,
    corpus_index: dict[str, dict],
    content_by_id: dict[str, str] | None = None,
    *,
    min_title_overlap: float = DEFAULT_MIN_TITLE_OVERLAP,
    min_quote_overlap: float = DEFAULT_MIN_QUOTE_OVERLAP,
) -> ProposalResult:
    """제안 하나의 근거 인용을 검증합니다.

    Args:
        proposal: ``{"title": ..., "evidence": [{"article_id": ..., "quote": ...}]}`` 형태.
        corpus_index: :func:`build_corpus_index` 결과.
        content_by_id: 로컬 전문(gitignored). 없으면 ``engineering_focus`` 사용.
        min_title_overlap: engineering_focus 유효성 임계값.
        min_quote_overlap: quote 겹침 임계값.

    Returns:
        :class:`ProposalResult` — 유효 근거만 남긴 제안과 삭제 목록.
    """
    valid_evidence: list[dict] = []
    dropped: list[DroppedEvidence] = []

    for ev_ref in proposal.get("evidence") or []:
        article_id: str = ev_ref.get("article_id", "")
        quote: str = ev_ref.get("quote", "")

        # 레이어 1: article_id 멤버십
        corpus_item = corpus_index.get(article_id)
        if corpus_item is None:
            dropped.append(
                DroppedEvidence(
                    article_id=article_id,
                    quote=quote,
                    reason="unknown_article_id",
                )
            )
            continue

        # 레이어 2: engineering_focus 유효성 (title 키워드 겹침)
        if not is_engineering_focus_valid(corpus_item, min_title_overlap=min_title_overlap):
            dropped.append(
                DroppedEvidence(
                    article_id=article_id,
                    quote=quote,
                    reason="invalid_engineering_focus",
                )
            )
            continue

        # 레이어 3: quote 겹침
        if not is_quote_grounded(
            quote,
            article_id,
            corpus_index,
            content_by_id,
            min_quote_overlap=min_quote_overlap,
        ):
            dropped.append(
                DroppedEvidence(
                    article_id=article_id,
                    quote=quote,
                    reason="quote_not_grounded",
                )
            )
            continue

        valid_evidence.append(ev_ref)

    kept_proposal = {**proposal, "evidence": valid_evidence}
    return ProposalResult(
        proposal=kept_proposal,
        dropped_evidence=dropped,
        kept=len(valid_evidence) > 0,
    )


def validate_proposals(
    proposals: dict,
    corpus: list[dict],
    content_by_id: dict[str, str] | None = None,
    *,
    min_title_overlap: float = DEFAULT_MIN_TITLE_OVERLAP,
    min_quote_overlap: float = DEFAULT_MIN_QUOTE_OVERLAP,
) -> ValidationReport:
    """모든 제안(new + deep_dive)의 근거 인용을 검증합니다.

    근거가 0개가 된 제안은 드롭하고 리포트에 기록합니다.

    Args:
        proposals: ``{"new": [...], "deep_dive": [...]}`` 형태의 dict.
        corpus: area evidence 배열 (``article_id``, ``title``, ``engineering_focus`` 포함).
        content_by_id: 로컬 본문 매핑 (gitignored). 없으면 ``engineering_focus`` 사용.
        min_title_overlap: engineering_focus 유효성 임계값. 기본값 0.3.
        min_quote_overlap: quote 겹침 임계값. 기본값 0.1.

    Returns:
        :class:`ValidationReport` — 검증된 제안, 드롭 목록, 집계 통계.
    """
    corpus_index = build_corpus_index(corpus)

    kept_new: list[dict] = []
    kept_deep: list[dict] = []
    dropped_proposals: list[dict] = []
    all_dropped_evidence: list[DroppedEvidence] = []

    total_ev = 0
    kept_ev = 0

    def _process(section: list[dict], kept_list: list[dict]) -> None:
        nonlocal total_ev, kept_ev
        for proposal in section:
            result = validate_proposal(
                proposal,
                corpus_index,
                content_by_id,
                min_title_overlap=min_title_overlap,
                min_quote_overlap=min_quote_overlap,
            )
            ev_count = len(proposal.get("evidence") or [])
            total_ev += ev_count
            kept_ev += len(result["proposal"]["evidence"])
            all_dropped_evidence.extend(result["dropped_evidence"])

            if result["kept"]:
                kept_list.append(result["proposal"])
            else:
                dropped_proposals.append(proposal)

    _process(proposals.get("new") or [], kept_new)
    _process(proposals.get("deep_dive") or [], kept_deep)

    total_proposals = len(proposals.get("new") or []) + len(proposals.get("deep_dive") or [])
    kept_count = len(kept_new) + len(kept_deep)

    return ValidationReport(
        proposals={"new": kept_new, "deep_dive": kept_deep},
        dropped_proposals=dropped_proposals,
        dropped_evidence=all_dropped_evidence,
        stats={
            "total_proposals": total_proposals,
            "kept_proposals": kept_count,
            "dropped_proposals": len(dropped_proposals),
            "total_evidence": total_ev,
            "kept_evidence": kept_ev,
            "dropped_evidence": len(all_dropped_evidence),
        },
    )
