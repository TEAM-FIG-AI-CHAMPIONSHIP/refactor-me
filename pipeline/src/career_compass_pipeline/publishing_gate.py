"""게시 전 최소 기준 게이트(publishing gate)를 확인합니다.

``proposal_validator``(#107)가 걸러낸 뒤 남은 Analysis가 실제로
화면에 노출될 최소 품질 조건을 충족하는지 결정적으로 판단합니다.

여기서 탈락한 회사×직무 조합은 ``data/index.json``의 "저물량/제외"
목록에 반영되어 화면에 노출되지 않습니다.

게이트 기준
-----------
- **신규 제안 수**: ``suggestions.new``가 0이면 제외.
  ("제안이 없으면 그 화면을 보여줄 이유가 없다")
- **블로그 근거 수**: ``evidence[]`` 중 ``source == "blog"``인 항목이
  ``min_blog_evidence`` 미만이면 제외.
  ("블로그 글 수가 적으면 조직 파악 신뢰도가 낮다")

LLM 호출 없음, 결정적(deterministic) 판단.

기능명세 참조:
  F-02. 조직 파악 (S2): 최소 물량 기준을 충족해야 화면에 노출한다.
  F-03. 프로젝트 방향 제안 (S3): 신규 제안이 있어야 결과 화면이 성립한다.
"""

from __future__ import annotations

from typing import TypedDict

# ── 기본 임계값 ───────────────────────────────────────────────────────────────

DEFAULT_MIN_NEW_SUGGESTIONS: int = 1
"""신규 제안 최소 개수. 0개면 제외."""

DEFAULT_MIN_BLOG_EVIDENCE: int = 2
"""블로그 근거 문서 최소 편수. 미만이면 제외.

2는 근거가 한 편뿐인 구간만 걸러내는 최소값이다. 예전에는 5였는데,
그 값은 부분 문자열 매칭으로 근거 수가 부풀려진 직무 태그 위에서 정한
것이었다. 재분류(#159)로 태그를 바로잡자 같은 5가 훨씬 엄격해졌고
(kt-cloud/data-ai 106→14, toss/backend 40→9), mobile이 사실상 사라졌다.
한 편짜리 조합은 영역이 하나뿐이고 그 한 편마저 제목으로 직무가
확인되지 않는 경우가 있어 구조적으로 약하다. 2편과 3편 구간의 근거
질은 같아서(제목만으로 직무 확인 68% vs 67%) 3으로 올려 얻는 것은 없다.

``data/published/index.json`` 의 선언 기준도 같은 값이다
(``role_relabel/build_index.py`` 가 이 상수를 가져다 쓴다) — 선언한
페이지가 게이트에 걸려 영원히 "준비 중"으로 남지 않게 하기 위해서다.
"""


# ── 출력 타입 ──────────────────────────────────────────────────────────────────


class GateResult(TypedDict):
    """단일 Analysis의 게이트 판단 결과."""

    publish: bool
    """True면 게시 대상, False면 제외 대상."""

    reasons: list[str]
    """제외 사유 목록. publish=True 이면 빈 리스트.

    가능한 값:
      - ``"no_new_suggestions"``: 신규 제안이 0개
      - ``"below_min_blog_evidence"``: 블로그 근거가 임계값 미만
    """

    stats: dict[str, int]
    """판단에 사용된 수치.

    키: ``new_suggestions``, ``blog_evidence_count``
    """


class GateSummary(TypedDict):
    """여러 Analysis를 일괄 처리한 게이트 결과 요약."""

    included: list[dict]
    """게시 대상 Analysis 목록."""

    excluded: list[dict]
    """제외 대상 Analysis 목록 (원본 dict 그대로)."""

    exclusion_reasons: list[dict]
    """제외 사유 레코드.

    각 항목: ``{"company": str, "job": str, "reasons": list[str], "stats": dict}``
    """

    stats: dict[str, int]
    """집계: ``total``, ``included``, ``excluded``."""


# ── 내부 유틸 ─────────────────────────────────────────────────────────────────


def _count_new_suggestions(analysis: dict) -> int:
    """``suggestions.new`` 개수를 반환합니다."""
    suggestions = analysis.get("suggestions") or {}
    new = suggestions.get("new") or []
    return len(new)


def _count_blog_evidence(analysis: dict) -> int:
    """``evidence[]`` 중 ``source == "blog"``인 항목 수를 반환합니다."""
    evidence = analysis.get("evidence") or []
    return sum(1 for ev in evidence if ev.get("source") == "blog")


# ── 공개 함수 ─────────────────────────────────────────────────────────────────


def check_gate(
    analysis: dict,
    *,
    min_new_suggestions: int = DEFAULT_MIN_NEW_SUGGESTIONS,
    min_blog_evidence: int = DEFAULT_MIN_BLOG_EVIDENCE,
) -> GateResult:
    """Analysis 하나가 게시 최소 기준을 충족하는지 확인합니다.

    Args:
        analysis: 화면 ``Analysis`` 타입과 같은 모양의 dict.
        min_new_suggestions: 신규 제안 최소 개수. 기본값 1.
        min_blog_evidence: 블로그 근거 최소 편수. 기본값 2.

    Returns:
        :class:`GateResult` — 게시 여부, 제외 사유, 판단 수치.
    """
    new_count = _count_new_suggestions(analysis)
    blog_count = _count_blog_evidence(analysis)

    reasons: list[str] = []

    if new_count < min_new_suggestions:
        reasons.append("no_new_suggestions")

    if blog_count < min_blog_evidence:
        reasons.append("below_min_blog_evidence")

    return GateResult(
        publish=len(reasons) == 0,
        reasons=reasons,
        stats={
            "new_suggestions": new_count,
            "blog_evidence_count": blog_count,
        },
    )


def run_gate(
    analyses: list[dict],
    *,
    min_new_suggestions: int = DEFAULT_MIN_NEW_SUGGESTIONS,
    min_blog_evidence: int = DEFAULT_MIN_BLOG_EVIDENCE,
) -> GateSummary:
    """여러 Analysis를 일괄 처리해 게시/제외 목록을 만듭니다.

    제외된 항목은 ``exclusion_reasons``에 사유와 수치를 기록합니다.
    이 목록을 ``data/index.json`` 생성 단계에서 "저물량/제외" 처리에 활용합니다.

    Args:
        analyses: Analysis dict 목록. 각 항목에 ``company``, ``job`` 필드가 있어야
            사유 레코드에 이름이 기록됩니다.
        min_new_suggestions: 신규 제안 최소 개수. 기본값 1.
        min_blog_evidence: 블로그 근거 최소 편수. 기본값 2.

    Returns:
        :class:`GateSummary` — 게시 목록, 제외 목록, 사유 레코드, 집계.
    """
    included: list[dict] = []
    excluded: list[dict] = []
    exclusion_reasons: list[dict] = []

    for analysis in analyses:
        result = check_gate(
            analysis,
            min_new_suggestions=min_new_suggestions,
            min_blog_evidence=min_blog_evidence,
        )
        if result["publish"]:
            included.append(analysis)
        else:
            excluded.append(analysis)
            company = (analysis.get("company") or {}).get("slug", "unknown")
            job = (analysis.get("job") or {}).get("slug", "unknown")
            exclusion_reasons.append(
                {
                    "company": company,
                    "job": job,
                    "reasons": result["reasons"],
                    "stats": result["stats"],
                }
            )

    return GateSummary(
        included=included,
        excluded=excluded,
        exclusion_reasons=exclusion_reasons,
        stats={
            "total": len(analyses),
            "included": len(included),
            "excluded": len(excluded),
        },
    )
