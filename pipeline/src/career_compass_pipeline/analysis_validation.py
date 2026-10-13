"""게시 직전 Analysis의 구조·참조 무결성을 검증합니다.

기능명세 연결: F-02/F-03 — 화면(``apps/web/src/types/data.ts``)이 읽는
``Analysis`` 형식을 기준으로, 제안·영역·근거 사이의 id 참조가 전부 닫혀
있는지와 제안 개수 하한을 게시 전에 코드로 확인합니다.

#107(근거 문장·문서 실재 검증)과 역할이 다릅니다:
  - #107: 제안에 적힌 근거가 원문 내용과 맞는지 → 안 맞으면 그 제안(문장) 삭제
  - 이 모듈: #107이 걸러내고 남긴 JSON이 화면·게시 계약상 참조가 전부
    닫혀 있는지 → #107 출력을 그대로 입력받아도 동작합니다

``pipeline/src/career_compass_pipeline/contracts.py`` 와는 검증 대상 문서가
다릅니다 (contracts.py는 packages/contracts의 role/experience/company-project
스키마 문서를, 이 모듈은 화면이 읽는 Analysis 형식을 검증합니다). 두 문서
형식이 아직 갈라져 있다는 점은 packages/contracts/README.md의
"화면이 읽는 형식과 아직 다릅니다"를 참고하세요 — 이 모듈은 그 중 화면 쪽
형식을 우선합니다.

LLM 호출 없음, 결정적(deterministic) 검증.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from career_compass_pipeline.posting_evidence import EVIDENCE_ID_PREFIX as _JOB_EVIDENCE_PREFIX
from career_compass_pipeline.suggestion_wording import wording_problems

JsonObject = Mapping[str, Any]

# 기능명세: 직접 풀어 볼 문제 2~6개, 따라 해 볼 사례 3~6개.
#
# 하한이 비대칭인 이유는 두 무리가 읽히는 방식이 다르기 때문입니다. 신규는
# 조건 없이 누구나 고를 수 있어서 2개면 고를 거리가 됩니다. 심화는 "…를
# 만들었다면" 이라 그 경험이 없는 사람에게는 카드가 없는 것과 같고, 장수가
# 줄면 걸릴 확률이 같이 떨어집니다 — 실제로 세어 보면 심화 2장은 경험 카탈로그
# 29개 항목 중 2개만 덮고, 3장이면 4개, 5장이면 7개를 덮습니다.
#
# 상한을 두는 이유는 카드가 2열 격자라서입니다. 일곱 장이 넘어가면 넉 줄이
# 되고, 그쯤에서 읽는 사람이 끝까지 안 봅니다. 근거가 20건 넘는 조합도 실제
# 생성량은 신규 4·심화 5 언저리라 6은 넉넉한 상한입니다.
MIN_NEW_SUGGESTIONS = 2
MAX_NEW_SUGGESTIONS = 6
MIN_DEEPEN_SUGGESTIONS = 3
MAX_DEEPEN_SUGGESTIONS = 6


class AnalysisValidationError(ValueError):
    """Analysis가 화면·게시 계약상 참조 무결성을 만족하지 못할 때 발생합니다."""


# ── 필드·타입 헬퍼 ────────────────────────────────────────────────────────────
# contracts.py와 검증 대상 문서가 다르므로 헬퍼를 공유하지 않고 이 모듈 안에
# 따로 둡니다 — 한쪽 문서 형식이 바뀌어도 다른 쪽 검증이 조용히 영향받지
# 않게 하기 위해서입니다.


def _mapping(value: Any, label: str, errors: list[str]) -> JsonObject:
    if not isinstance(value, Mapping):
        errors.append(f"{label} must be an object")
        return {}
    return value


def _string(value: Any, label: str, errors: list[str]) -> str:
    if not isinstance(value, str) or not value:
        errors.append(f"{label} must be a non-empty string")
        return ""
    return value


def _string_allow_empty(value: Any, label: str, errors: list[str]) -> str:
    """``_string`` 과 같지만 빈 문자열을 허용합니다.

    ``Evidence.publishedAt`` 처럼 "값이 없으면 빈 문자열" 이 문서화된 계약인
    필드에 씁니다 (``evidence.py`` 의 ``build_evidence_catalog`` 참고) — 필드
    자체가 없거나 문자열이 아니면 여전히 오류입니다.
    """
    if not isinstance(value, str):
        errors.append(f"{label} must be a string")
        return ""
    return value


def _is_int(value: Any) -> bool:
    """``bool`` 은 ``int`` 의 서브클래스라 ``isinstance(True, int)`` 가 참입니다.

    ``counts.blog: true`` 같은 값이 정수 검증을 조용히 통과하지 않도록
    ``isinstance`` 대신 이 헬퍼를 씁니다.
    """
    return isinstance(value, int) and not isinstance(value, bool)


def _records(value: Any, label: str, errors: list[str]) -> list[JsonObject]:
    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)):
        errors.append(f"{label} must be an array")
        return []

    records: list[JsonObject] = []
    for index, item in enumerate(value):
        if not isinstance(item, Mapping):
            errors.append(f"{label}[{index}] must be an object")
            continue
        records.append(item)
    return records


def _string_list(value: Any, label: str, errors: list[str]) -> list[str]:
    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)):
        errors.append(f"{label} must be an array")
        return []

    ids: list[str] = []
    for index, item in enumerate(value):
        if not isinstance(item, str) or not item:
            errors.append(f"{label}[{index}] must be a non-empty string")
            continue
        ids.append(item)
    return ids


def _index_unique(
    records: Iterable[JsonObject], label: str, errors: list[str]
) -> dict[str, JsonObject]:
    """레코드를 ``id`` 필드 기준으로 색인합니다.

    id가 없거나 중복이면 그 레코드는 색인에서 빠지고 errors에 남습니다 —
    이후 그 id를 참조하는 다른 검증은 "unknown id"로 자연히 함께 실패합니다.
    """
    indexed: dict[str, JsonObject] = {}
    for index, record in enumerate(records):
        record_id = record.get("id")
        if not isinstance(record_id, str) or not record_id:
            errors.append(f"{label}[{index}] has no valid id")
            continue
        if record_id in indexed:
            errors.append(f"duplicate {label} id: {record_id}")
            continue
        indexed[record_id] = record
    return indexed


def _experience_item_ids(experience_catalog: JsonObject, errors: list[str]) -> set[str]:
    """``data/experience.json`` 형식에서 item id 전체를 모읍니다.

    그룹의 ``appliesTo``(직무 제한)는 화면 노출 범위일 뿐 참조 유효성과는
    무관하므로 구분하지 않고 전체 그룹을 대상으로 합니다.
    """
    item_ids: set[str] = set()
    groups = _records(experience_catalog.get("groups"), "experience_catalog.groups", errors)
    for group_index, group in enumerate(groups):
        items = _records(group.get("items"), f"experience_catalog.groups[{group_index}].items", errors)
        for item in items:
            item_id = item.get("id")
            if isinstance(item_id, str) and item_id:
                item_ids.add(item_id)
    return item_ids


# ── 개별 섹션 검증 ────────────────────────────────────────────────────────────


def _validate_evidence(
    analysis: JsonObject, errors: list[str]
) -> dict[str, JsonObject]:
    records = _records(analysis.get("evidence"), "evidence", errors)
    evidence_by_id = _index_unique(records, "evidence", errors)

    for evidence_id, evidence in evidence_by_id.items():
        _string(evidence.get("title"), f"evidence {evidence_id}.title", errors)
        _string(evidence.get("url"), f"evidence {evidence_id}.url", errors)
        # publishedAt은 "알 수 없으면 빈 문자열"이 정상 상태라 존재·타입만 본다.
        _string_allow_empty(evidence.get("publishedAt"), f"evidence {evidence_id}.publishedAt", errors)
        source = evidence.get("source")
        if source not in ("blog", "job"):
            errors.append(
                f'evidence {evidence_id}.source must be "blog" or "job", got {source!r}'
            )

    return evidence_by_id


def _validate_domains(
    analysis: JsonObject, evidence_by_id: dict[str, JsonObject], errors: list[str]
) -> dict[str, JsonObject]:
    records = _records(analysis.get("domains"), "domains", errors)
    domains_by_id = _index_unique(records, "domain", errors)

    for domain_id, domain in domains_by_id.items():
        _string(domain.get("label"), f"domain {domain_id}.label", errors)

        counts = _mapping(domain.get("counts"), f"domain {domain_id}.counts", errors)
        if not _is_int(counts.get("blog")):
            errors.append(f"domain {domain_id}.counts.blog must be an integer")
        if "job" in counts and not _is_int(counts["job"]):
            errors.append(f"domain {domain_id}.counts.job must be an integer")

        evidence_ids = _string_list(
            domain.get("evidenceIds"), f"domain {domain_id}.evidenceIds", errors
        )
        _check_unique_evidence_ids(evidence_ids, f"domain {domain_id}", errors)
        for evidence_id in evidence_ids:
            if evidence_id not in evidence_by_id:
                errors.append(f"domain {domain_id} references unknown evidence: {evidence_id}")

        _check_job_count_matches_evidence(domain_id, counts, evidence_ids, errors)

    return domains_by_id


def _check_job_count_matches_evidence(
    domain_id: str, counts: JsonObject, evidence_ids: list[str], errors: list[str]
) -> None:
    """칩에 적히는 ``공고 N건`` 과 그 아래 펼쳐지는 제목 수가 같은지 봅니다.

    둘은 한동안 출처가 달랐습니다 — ``counts.job`` 은 매칭 결과에서, 제목은
    공고 표에서 왔고, 표 쪽은 회사명 접두사로만 걸린 공고를 걸러 낸 뒤였습니다.
    그래서 메가존클라우드 한 영역이 **칩 143건 · 목록 14건**이었습니다. 숫자만
    있을 때는 아무도 몰랐고, 제목을 바로 아래 펼치고 나서야 사람이 화면에서
    찾았습니다(#233 리뷰).

    지금은 ``apply_posting_evidence`` 가 둘을 같은 표에서 셉니다. 다시 갈라지면
    여기서 걸립니다.

    **공고 근거가 하나도 없는 영역은 보지 않습니다.** 공고 표가 아직 없는
    회사는 ``counts.job`` 만 있고 근거가 없는 것이 정상이라, 그것까지 틀렸다고
    하면 이 검증이 "아직 안 한 일" 을 오류로 셉니다.
    """
    job_evidence = [
        evidence_id
        for evidence_id in evidence_ids
        if evidence_id.startswith(_JOB_EVIDENCE_PREFIX)
    ]
    if not job_evidence:
        return
    if counts.get("job") != len(job_evidence):
        errors.append(
            f"domain {domain_id}.counts.job is {counts.get('job')!r} "
            f"but it lists {len(job_evidence)} job evidence"
        )


def _check_unique_evidence_ids(ids: list[str], label: str, errors: list[str]) -> None:
    """근거 id 가 한 목록 안에서 유일한지 봅니다.

    ⊆ 와 길이만 보면 ``["ev-x", "ev-x"]`` 가 통과합니다 — 부분집합이고 길이도
    2 이기 때문입니다. 그래서 같은 글을 두 번 인용한 제안 107개가 검증을
    빠져나가 화면에서 같은 링크를 두 줄 그렸습니다(#188).

    ``evidenceIds`` 의 길이는 화면이 "근거 N건" 으로 그대로 보여 주는 수라,
    중복은 표시 오류이기도 합니다.
    """
    seen: set[str] = set()
    duplicated: list[str] = []
    for evidence_id in ids:
        if evidence_id in seen and evidence_id not in duplicated:
            duplicated.append(evidence_id)
        seen.add(evidence_id)
    for evidence_id in duplicated:
        errors.append(f"{label} lists duplicate evidence: {evidence_id}")


def _validate_suggestion_common(
    *,
    label: str,
    suggestion: JsonObject,
    domains_by_id: dict[str, JsonObject],
    evidence_by_id: dict[str, JsonObject],
    experience_item_ids: set[str],
    experience_field: str,
    errors: list[str],
) -> str:
    """``suggestions.new[]`` / ``suggestions.deepen[]`` 이 공유하는 필드를 검증합니다.

    두 타입은 경험 참조 필드 이름만 다릅니다
    (``NewSuggestion.coversItemIds`` / ``DeepenSuggestion.fromItemIds``) —
    ``experience_field`` 로 그 차이를 흡수합니다. 타입별 전용 필드
    (``title`` / ``from``·``to``)는 호출부(``_validate_new_suggestion`` /
    ``_validate_deepen_suggestion``)에서 따로 검증합니다.

    Returns:
        오류 메시지에 쓸 suggestion id (없으면 ``label`` 로 대체).
    """
    suggestion_id = _string(suggestion.get("id"), f"{label}.id", errors) or f"[{label}]"
    _string(suggestion.get("body"), f"{label} ({suggestion_id}).body", errors)
    _string_list(suggestion.get("steps"), f"{label} ({suggestion_id}).steps", errors)

    domain_id = suggestion.get("domainId")
    if domain_id not in domains_by_id:
        errors.append(f"{label} ({suggestion_id}) references unknown domain: {domain_id}")

    evidence_ids = _string_list(
        suggestion.get("evidenceIds"), f"{label} ({suggestion_id}).evidenceIds", errors
    )
    if not evidence_ids:
        errors.append(f"{label} ({suggestion_id}) has no evidence")
    _check_unique_evidence_ids(evidence_ids, f"{label} ({suggestion_id})", errors)
    for evidence_id in evidence_ids:
        if evidence_id not in evidence_by_id:
            errors.append(f"{label} ({suggestion_id}) references unknown evidence: {evidence_id}")

    referenced_item_ids = _string_list(
        suggestion.get(experience_field), f"{label} ({suggestion_id}).{experience_field}", errors
    )
    for item_id in referenced_item_ids:
        if item_id not in experience_item_ids:
            errors.append(
                f"{label} ({suggestion_id}) references unknown experience item: {item_id}"
            )

    return suggestion_id


def _validate_new_suggestion(
    *,
    label: str,
    suggestion: JsonObject,
    domains_by_id: dict[str, JsonObject],
    evidence_by_id: dict[str, JsonObject],
    experience_item_ids: set[str],
    errors: list[str],
) -> None:
    suggestion_id = _validate_suggestion_common(
        label=label,
        suggestion=suggestion,
        domains_by_id=domains_by_id,
        evidence_by_id=evidence_by_id,
        experience_item_ids=experience_item_ids,
        experience_field="coversItemIds",
        errors=errors,
    )
    _string(suggestion.get("title"), f"{label} ({suggestion_id}).title", errors)
    _check_wording("new", label, suggestion_id, suggestion, errors)


def _validate_deepen_suggestion(
    *,
    label: str,
    suggestion: JsonObject,
    domains_by_id: dict[str, JsonObject],
    evidence_by_id: dict[str, JsonObject],
    experience_item_ids: set[str],
    errors: list[str],
) -> None:
    suggestion_id = _validate_suggestion_common(
        label=label,
        suggestion=suggestion,
        domains_by_id=domains_by_id,
        evidence_by_id=evidence_by_id,
        experience_item_ids=experience_item_ids,
        experience_field="fromItemIds",
        errors=errors,
    )
    _string(suggestion.get("from"), f"{label} ({suggestion_id}).from", errors)
    _string(suggestion.get("to"), f"{label} ({suggestion_id}).to", errors)
    _check_wording("deepen", label, suggestion_id, suggestion, errors)


def _check_wording(
    kind: str, label: str, suggestion_id: str, suggestion: JsonObject, errors: list[str]
) -> None:
    """제목 칸 끝맺음 · 괄호, 끝 마침표(#252, ``suggestion_wording``).

    경고(snake_case 이름 · 쉼표 덩어리)는 게시를 막지 않아 여기서 보지 않습니다.
    생성 검증(``import_responses``)이 경고로 남깁니다.
    """
    wording_errors, _ = wording_problems(kind, suggestion)
    for message in wording_errors:
        errors.append(f"{label} ({suggestion_id}) wording: {message}")


def _reject_duplicate_suggestion_ids(
    new_suggestions: list[JsonObject],
    deepen_suggestions: list[JsonObject],
    errors: list[str],
) -> None:
    """``suggestions.new`` 와 ``suggestions.deepen`` 을 합친 범위에서 id 중복을 거부합니다.

    화면은 제안 id를 React key이자 선택 상태 키로 함께 쓰므로, 신규·심화
    사이에 id가 겹치면 서로 다른 카드가 같은 카드로 취급됩니다. id가
    없거나 빈 문자열인 경우는 이미 ``_validate_suggestion_common`` 이 따로
    보고하므로 여기서는 건너뜁니다.
    """
    seen: set[str] = set()
    for suggestion in (*new_suggestions, *deepen_suggestions):
        suggestion_id = suggestion.get("id")
        if not isinstance(suggestion_id, str) or not suggestion_id:
            continue
        if suggestion_id in seen:
            errors.append(
                "duplicate suggestion id across suggestions.new/deepen: " + suggestion_id
            )
            continue
        seen.add(suggestion_id)


# ── 공개 진입점 ───────────────────────────────────────────────────────────────


def validate_analysis(
    analysis: JsonObject,
    experience_catalog: JsonObject,
    *,
    min_new_suggestions: int = MIN_NEW_SUGGESTIONS,
    min_deepen_suggestions: int = MIN_DEEPEN_SUGGESTIONS,
    max_new_suggestions: int = MAX_NEW_SUGGESTIONS,
    max_deepen_suggestions: int = MAX_DEEPEN_SUGGESTIONS,
) -> None:
    """Analysis 하나가 게시해도 되는 상태인지 확인합니다.

    Args:
        analysis: 화면 ``Analysis`` 타입과 같은 모양의 dict
            (``data/published/{회사}/{직무}.json`` 이 될 문서).
        experience_catalog: ``data/experience.json`` 과 같은 모양의 dict.
        min_new_suggestions: 신규 제안 개수 하한. 미달이면 거부합니다.
        min_deepen_suggestions: 심화 제안 개수 하한. 미달이면 거부합니다.
        max_new_suggestions: 신규 제안 개수 상한. 초과하면 거부합니다.
        max_deepen_suggestions: 심화 제안 개수 상한. 초과하면 거부합니다.

    검증 항목:
        - 필수 필드·타입: ``generatedAt``, ``company``, ``job``, ``window``,
          ``domains``, ``suggestions``, ``evidence`` — 화면이 직접 렌더링하는
          ``Evidence.publishedAt``(빈 문자열은 허용), 신규 제안의 ``title``,
          심화 제안의 ``from``/``to`` 도 포함
        - ``suggestions.*.domainId`` ∈ ``domains[].id``
        - ``suggestions.*.evidenceIds`` ⊆ ``evidence[].id`` 이고 길이 ≥ 1
        - ``suggestions.*.evidenceIds`` · ``domains[].evidenceIds`` 안에
          같은 id 가 두 번 나오지 않음 — 화면이 같은 링크를 두 줄 그립니다
        - ``domains[].evidenceIds`` ⊆ ``evidence[].id``
        - ``coversItemIds``(신규) / ``fromItemIds``(심화) ⊆ 경험 카탈로그 item id
        - 제안 id는 ``suggestions.new``/``suggestions.deepen``을 합친 범위에서 유일
        - 개수 범위: 신규 ``min_new_suggestions`` ~ ``max_new_suggestions``,
          심화 ``min_deepen_suggestions`` ~ ``max_deepen_suggestions``
        - 문구 형식(#252): 제목 칸(``title`` · ``from`` · ``to``)의 끝맺음과 괄호,
          제목 칸 · ``steps`` 끝 마침표 — ``suggestion_wording.wording_problems``

    Raises:
        AnalysisValidationError: 깨진 필드·참조를 전부 모아 한 번에 알려줍니다.
            메시지는 어떤 항목의 어떤 필드가 왜 깨졌는지를 담습니다.
    """
    errors: list[str] = []

    _string(analysis.get("generatedAt"), "generatedAt", errors)

    company = _mapping(analysis.get("company"), "company", errors)
    _string(company.get("slug"), "company.slug", errors)
    _string(company.get("name"), "company.name", errors)

    job = _mapping(analysis.get("job"), "job", errors)
    _string(job.get("slug"), "job.slug", errors)
    _string(job.get("name"), "job.name", errors)

    window = _mapping(analysis.get("window"), "window", errors)
    _string(window.get("from"), "window.from", errors)
    _string(window.get("to"), "window.to", errors)

    evidence_by_id = _validate_evidence(analysis, errors)
    domains_by_id = _validate_domains(analysis, evidence_by_id, errors)
    experience_item_ids = _experience_item_ids(experience_catalog, errors)

    suggestions = _mapping(analysis.get("suggestions"), "suggestions", errors)
    new_suggestions = _records(suggestions.get("new"), "suggestions.new", errors)
    deepen_suggestions = _records(suggestions.get("deepen"), "suggestions.deepen", errors)

    for index, suggestion in enumerate(new_suggestions):
        _validate_new_suggestion(
            label=f"suggestions.new[{index}]",
            suggestion=suggestion,
            domains_by_id=domains_by_id,
            evidence_by_id=evidence_by_id,
            experience_item_ids=experience_item_ids,
            errors=errors,
        )

    for index, suggestion in enumerate(deepen_suggestions):
        _validate_deepen_suggestion(
            label=f"suggestions.deepen[{index}]",
            suggestion=suggestion,
            domains_by_id=domains_by_id,
            evidence_by_id=evidence_by_id,
            experience_item_ids=experience_item_ids,
            errors=errors,
        )

    _reject_duplicate_suggestion_ids(new_suggestions, deepen_suggestions, errors)

    if len(new_suggestions) < min_new_suggestions:
        errors.append(
            f"suggestions.new has {len(new_suggestions)} item(s), "
            f"below the minimum of {min_new_suggestions}"
        )
    if len(deepen_suggestions) < min_deepen_suggestions:
        errors.append(
            f"suggestions.deepen has {len(deepen_suggestions)} item(s), "
            f"below the minimum of {min_deepen_suggestions}"
        )
    if len(new_suggestions) > max_new_suggestions:
        errors.append(
            f"suggestions.new has {len(new_suggestions)} item(s), "
            f"above the maximum of {max_new_suggestions}"
        )
    if len(deepen_suggestions) > max_deepen_suggestions:
        errors.append(
            f"suggestions.deepen has {len(deepen_suggestions)} item(s), "
            f"above the maximum of {max_deepen_suggestions}"
        )

    if errors:
        raise AnalysisValidationError("Invalid Analysis:\n- " + "\n- ".join(errors))
