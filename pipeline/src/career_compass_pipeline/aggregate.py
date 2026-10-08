"""Area evidence를 Analysis용 domains 목록으로 집계합니다.

``build_areas_per_company.py``가 생성한 Area 데이터를 받아
``apps/web/src/types/data.ts``의 ``Domain`` 타입에 맞는
``domains[]`` 배열을 만듭니다.

집계 로직만 담당합니다 — LLM 호출 없음, 결정적(deterministic) 변환.
"""

from __future__ import annotations

import re
from typing import TypedDict

from career_compass_pipeline.posting_counts import label_grounds_count

# ── 출력 타입 ──────────────────────────────────────────────────────────────────


class Domain(TypedDict):
    """웹 Analysis.domains[] 항목 하나."""

    id: str
    """``dom-`` 접두사를 가진 kebab-slug. Area id 기반으로 결정적으로 생성."""

    label: str
    """화면에 표시할 Area 이름 (한국어 가능)."""

    counts: dict[str, int]
    """출처별 근거 문서 건수. 예: ``{"blog": 4}`` 또는 ``{"blog": 3, "job": 1}``."""

    evidenceIds: list[str]
    """``ev-`` 접두사를 가진 근거 문서 id 목록. article_id 기반으로 결정적으로 생성."""


# ── 내부 상수 ──────────────────────────────────────────────────────────────────

_NON_SLUG_RE = re.compile(r"[^a-z0-9]+")
_DOMAIN_ID_PREFIX = "dom-"
_EVIDENCE_ID_PREFIX = "ev-"
_DEFAULT_SOURCE = "blog"


# ── 공개 헬퍼 ─────────────────────────────────────────────────────────────────


def area_to_domain_id(area: dict) -> str:
    """Area dict에서 결정적인 domain id를 생성합니다.

    ``area["id"]``가 있으면 그것을 그대로 씁니다.
    없으면 ``area_name``을 ASCII-only kebab-slug로 변환합니다
    (한글 등 비ASCII 문자는 하이픈으로 대체).

    Args:
        area: Area dict. ``id`` 또는 ``area_name`` 필드를 사용.

    Returns:
        ``"dom-"`` 로 시작하는 문자열.
    """
    area_id: str = area.get("id", "")
    if area_id:
        return f"{_DOMAIN_ID_PREFIX}{area_id}"

    # fallback: area_name → ASCII kebab (한글은 하이픈으로 대체됨)
    name: str = area.get("area_name", "unknown")
    slug = _NON_SLUG_RE.sub("-", name.lower()).strip("-")[:50]
    return f"{_DOMAIN_ID_PREFIX}{slug or 'area'}"


def article_id_to_evidence_id(article_id: str) -> str:
    """article_id로 결정적인 evidence id를 생성합니다.

    Args:
        article_id: 콘텐츠 해시 기반 article_id (예: ``"40ca85f39b5dc7ec"``).

    Returns:
        ``"ev-"`` 로 시작하는 문자열.
    """
    return f"{_EVIDENCE_ID_PREFIX}{article_id}"


# ── 핵심 집계 함수 ────────────────────────────────────────────────────────────


def build_domains(
    areas: list[dict],
    role: str,
    *,
    source_by_id: dict[str, str] | None = None,
    posting_counts: dict[str, int] | None = None,
    posting_tokens: dict[str, list[str]] | None = None,
    min_evidence: int = 1,
) -> list[Domain]:
    """Area 목록을 Analysis용 ``domains[]``로 변환합니다.

    각 Domain은 하나의 Area를 특정 직무(role)에 해당하는 근거만 남겨
    필터링한 결과입니다. 해당 직무 근거가 ``min_evidence``건 미만이면
    그 Area는 출력에서 제외됩니다.

    Args:
        areas: ``build_areas_per_company.py`` 출력의 Area 목록.
            각 항목은 ``evidence[]`` 배열을 포함해야 합니다.
            evidence 항목은 ``article_id``, ``roles`` 필드를 가집니다.
            ``id`` 필드가 있으면 domain id 생성에 사용합니다.
        role: 필터링할 직무 슬러그 (예: ``"backend"``, ``"frontend"``).
        source_by_id: ``article_id → "blog"|"job"`` 매핑. 생략하면 모든
            evidence가 ``"blog"`` (기술 블로그)로 처리됩니다.
        posting_counts: ``Area id → 매칭된 채용 공고 건수``. 있으면 그 Area의
            ``counts["job"]`` 에 넣습니다. 맵에 없는 Area는 ``job`` 키를
            생략합니다 (웹 칩이 ``counts.job`` 없음을 이미 방어합니다).
        posting_tokens: ``Area id → 공고 매칭에 쓴 이름 토큰``. 있으면 칩 이름
            (label)에 토큰이 하나도 없는 Area 는 공고 건수가 0보다 커도 ``job``
            을 생략합니다 (``posting_counts.label_grounds_count``).
        min_evidence: 이 role의 근거가 이 수 미만이면 Area를 제외합니다.
            기본값 1 — 근거가 0건이면 제외.

    Returns:
        ``Domain`` TypedDict 목록. 입력 areas 순서를 유지합니다.

    Notes:
        - 같은 ``article_id``가 한 Area의 evidence에 중복 등장해도
          한 건으로만 셉니다 (중복 제거, 첫 번째 등장 순서 유지).
        - domain id는 Area ``id`` 필드 기반으로 결정적으로 생성됩니다.
          Area에 ``id``가 없으면 ``area_name``을 kebab으로 변환합니다.
        - domain id 충돌 시 자동으로 숫자 접미사(-2, -3, …)를 붙입니다.
        - ``posting_counts`` 를 쓰지 않을 때 ``counts``의 합계는
          ``evidenceIds``의 길이와 같습니다. 여기서 ``posting_counts`` 로 넣는
          ``counts["job"]`` 은 evidence가 아니라 Area에 매칭된 공고 수라서
          이 합계에 포함되지 않습니다.
        - **게시 뒤에는 그 숫자가 다시 쓰입니다.** ``posting_evidence`` 가
          공고 제목을 ``evidenceIds`` 에 올리면서 ``counts["job"]`` 을 공고
          표에서 다시 세기 때문입니다. 여기 넣는 수는 회사명 접두사로만 걸린
          공고까지 세지만 표는 그것을 걸러 낸 뒤라, 두 수가 다를 수 있습니다
          (메가존클라우드 143 → 14). 최종값은 표 쪽이고, 둘이 어긋나면
          ``analysis_validation`` 이 잡습니다.
    """
    if source_by_id is None:
        source_by_id = {}

    domains: list[Domain] = []
    seen_domain_ids: set[str] = set()

    for area in areas:
        raw_evidence: list[dict] = area.get("evidence") or []

        # 1) 이 role의 근거만 추출
        role_evidence = [
            ev for ev in raw_evidence
            if role in (ev.get("roles") or [])
        ]

        if len(role_evidence) < min_evidence:
            continue

        # 2) domain id 생성 (충돌 방지)
        base_id = area_to_domain_id(area)
        domain_id = _unique_id(base_id, seen_domain_ids)
        seen_domain_ids.add(domain_id)

        # 3) 같은 article_id 중복 제거 (순서 유지)
        deduped = deduplicate_evidence(role_evidence)

        # 4) 출처별 건수 집계 — blog는 항상 포함 (EvidenceCounts.blog는 required)
        counts: dict[str, int] = {"blog": 0}
        for ev in deduped:
            aid: str = ev.get("article_id", "")
            source = source_by_id.get(aid, _DEFAULT_SOURCE)
            counts[source] = counts.get(source, 0) + 1

        # 라벨은 직무별로 먼저 찾습니다. 재분류(role_relabel ④) 전에는
        # 영역 라벨이 회사 단위로 한 번만 쓰여 있어, 같은 회사의 네 직무가
        # 같은 칩을 봤습니다. ``labels_by_role`` 이 없는 영역은 아직
        # 재분류를 안 거친 것이라 예전 ``area_name`` 으로 떨어집니다.
        label = (area.get("labels_by_role") or {}).get(role) or area.get("area_name", "")

        # 4-1) 매칭된 공고 건수 — evidence가 아니므로 위 집계와 별개로 덮어씁니다.
        #      칩 이름이 매칭 근거와 이어지지 않으면 붙이지 않습니다.
        if posting_counts is not None and area.get("id") in posting_counts:
            count = posting_counts[area["id"]]
            tokens = None if posting_tokens is None else posting_tokens.get(area["id"])
            if count == 0 or posting_tokens is None or label_grounds_count(label, tokens):
                counts["job"] = count

        # 5) evidence id 목록
        evidence_ids = [
            article_id_to_evidence_id(ev["article_id"])
            for ev in deduped
            if ev.get("article_id")
        ]

        domains.append(
            Domain(
                id=domain_id,
                label=label,
                counts=counts,
                evidenceIds=evidence_ids,
            )
        )

    return domains


# ── 내부 유틸 ─────────────────────────────────────────────────────────────────


def _unique_id(base: str, seen: set[str]) -> str:
    """``base``가 ``seen``에 없으면 그대로, 있으면 ``-2``, ``-3``… 를 붙입니다."""
    if base not in seen:
        return base
    suffix = 2
    while f"{base}-{suffix}" in seen:
        suffix += 1
    return f"{base}-{suffix}"


def deduplicate_evidence(evidence: list[dict]) -> list[dict]:
    """``article_id`` 기준 중복 제거 (첫 번째 등장 순서 유지).

    ``article_id`` 가 없는 항목도 같이 버립니다 — 근거 id 를 만들 수 없어
    화면이 가리킬 자리가 없습니다.

    도메인(``build_domains``)과 제안(``analysis_converter``)이 **같은 규칙**을
    써야 해서 모듈 밖으로 엽니다. 전에는 도메인만 이 함수를 쓰고 제안은 모델이
    준 배열을 그대로 실어서, 같은 글을 두 번 인용한 제안 107개가 근거를 두 줄로
    그렸습니다(#188).
    """
    seen: set[str] = set()
    result: list[dict] = []
    for ev in evidence:
        aid: str = ev.get("article_id", "")
        if not aid or aid in seen:
            continue
        seen.add(aid)
        result.append(ev)
    return result


def deduplicate_ids(ids: list[object]) -> list[object]:
    """id 목록에서 **중복된 문자열만** 뺍니다 (첫 번째 등장 순서 유지).

    ``deduplicate_evidence`` 는 ``article_id`` 를 든 dict 를 접지만, 이미
    게시된 Analysis 에는 ``ev-`` 접두사가 붙은 문자열만 남아 있습니다. 같은
    순서 규칙을 문자열에 쓰는 자리입니다.

    문자열이 아닌 항목은 **판정하지 않고 자리도 그대로 둡니다.** 이 함수의
    약속이 "중복만 뺀다" 라서입니다 — 모양이 이상한 값을 같이 버리면 데이터가
    깨진 것을 지운 일이 "중복 제거" 로 보고되고, 부르는 쪽은 무엇이 사라졌는지
    알 수 없습니다. 걸러야 할 값이면 걸러 낸 쪽이 그렇다고 말해야 합니다.
    """
    seen: set[str] = set()
    result: list[object] = []
    for value in ids:
        if isinstance(value, str):
            if value in seen:
                continue
            seen.add(value)
        result.append(value)
    return result


def dedupe_published_evidence_ids(analysis: dict) -> int:
    """이미 게시된 Analysis 의 ``evidenceIds`` 중복만 제자리에서 뺍니다.

    ``analysis_converter`` 를 고쳐도 **이미 게시된 파일은 안 바뀝니다**. 다시
    생성하면 제안 문장까지 달라지므로, 게시본은 이 함수로 중복만 접습니다 —
    순서를 지키며 항목을 빼기만 하는 결정적 변환이라 여러 번 돌려도 같습니다.

    ``domains`` 와 ``suggestions`` 를 모두 봅니다. 지금 중복이 있는 것은 제안
    쪽뿐이지만(#188), 한쪽만 보면 나중에 다른 쪽이 생겼을 때 조용히 지나갑니다.

    **빼는 것은 중복뿐입니다.** 문자열이 아닌 항목이 섞여 있어도 지우지 않고
    그대로 둡니다 — 그런 값은 이 스크립트가 조용히 치울 것이 아니라 검증기가
    잡아야 할 것입니다(``analysis_validation``).

    Returns:
        중복을 뺀 목록의 수 (도메인 + 제안).
    """
    changed = 0
    buckets: list[dict] = list(analysis.get("domains") or [])
    for kind in ("new", "deepen"):
        buckets.extend((analysis.get("suggestions") or {}).get(kind) or [])

    for bucket in buckets:
        ids = bucket.get("evidenceIds")
        if not isinstance(ids, list):
            continue
        deduped = deduplicate_ids(ids)
        if deduped != ids:
            bucket["evidenceIds"] = deduped
            changed += 1
    return changed
