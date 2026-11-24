"""C안 생성기 출력(회사×직무 1장)을 화면 ``Analysis``로 변환합니다.

입력은 두 가지입니다:

1. 생성기 출력 — ``C_AN_SCHEMA.md``를 따르는 dict.
   ``{"company", "job", "suggestions": {"new": [...], "deepen": [...]}}``.
2. 그 회사의 Area 목록 — ``group*_areas.json`` 항목의 ``areas`` 배열
   (입력 팩이 아니라 원본 Area를 씁니다. ``domains``/``evidence``
   카탈로그는 역할(role) 전체 근거 기준으로 만들어야 하기 때문입니다).

축 변환이 아니라 **필드 매핑 + 검증 + 게이트**입니다 (C안 자체가
회사×직무 단위로 생성되므로, 생성 단위와 화면 단위가 이미 같습니다).

파이프라인 순서 (결정적, LLM 없음)
------------------------------------
1. ``build_domains`` / ``build_evidence_catalog`` — role 기준 집계
2. 제안의 quote를 ``proposal_validator``로 검증 — 근거 0개가 된 제안 삭제
3. 필드 매핑 — ``domainId``에 ``dom-`` 접두사, evidence에 ``ev-`` 접두사
4. 제안에 **내용 기반** ``id`` 부여 (``sg-{내용 해시 16자}``). 해시는 생성기 출력
   문구 그대로로 매기고, 화면에 싣는 제목 칸 · ``steps`` 에서만 끝 마침표를 뗍니다(#252).
   같은 생성 결과를 다시 변환하면 id 가 예전과 같아야 같은 프로젝트로 이어집니다
5. ``experience_linker.link_suggestions`` — 카탈로그에 없는 경험 id 제거.
   제안은 버리지 않습니다. 아래 "경험 연결" 참고
6. ``validate_analysis`` — **참조 무결성만** 확인 (아래 "하한 불일치" 참고). 문구
   형식(#252)은 무결성 검증에 섞지 않고 ``suggestion_wording`` 이 따로 봅니다 — 게시를
   막지 않고 ``wording_problems`` 로 알리기만 합니다
7. ``check_gate`` — 게시 여부는 이 단계만 결정
8. 통과분만 반환 (파일 쓰기는 호출부 CLI의 몫)

경험 연결 (이슈 #140)
--------------------------------------------------------
1차 생성은 ``coversItemIds``/``fromItemIds``를 채우지 않았고, 그래서 이
단계가 ``link_experience=False``로 꺼져 있었습니다(#134). 지금은 생성
프롬프트가 이 필드를 **채우도록** 바뀌었고(#140), 화면(#163)이 이 값으로
제안을 세 칸으로 나눕니다. 그래서 기본값이 **True**입니다.

켜 두는 이유는 ``validate_analysis``가 카탈로그에 없는 경험 id를 참조
무결성 오류로 잡기 때문입니다. 이 단계에서 무효 id를 안 지우면, 생성기가
id 하나를 잘못 적은 것만으로 그 조합 전체가 게시에 실패합니다.

유효 id가 0개가 된 제안은 **버리지 않습니다.** 화면이 빈 배열을 "아직 빈
곳" 으로 읽어 정상적으로 그리는 반면, 버리면 그 조합이 게시 하한(신규 2 ·
심화 3)에 걸려 페이지가 통째로 사라질 수 있습니다. 0개인 제안은
``empty_new_experience`` / ``empty_deepen_experience`` 에 리포트용으로만
모입니다.

게이트·검증 하한 불일치 (의도적으로 고정한 처리)
--------------------------------------------------
``analysis_validation.validate_analysis``의 기본값은 신규 ≥2·심화 ≥3인
반면, ``publishing_gate.check_gate``의 게시 기준은 신규 ≥1·blog 근거
≥2입니다(``DEFAULT_MIN_BLOG_EVIDENCE``. 재분류로 태그를 바로잡으면서
5 에서 내려왔습니다 — `#159`). 두 기준을 그대로 이어 붙이면 신규 제안이 1~2개뿐인, 원래는
게시 가능한 조합(GS리테일처럼 검증 후 신규가 줄어든 경우)이
``validate_analysis``에서 먼저 막혀 게이트까지 가지도 못합니다.

그래서 이 모듈은 **``validate_analysis``를 개수 하한 없이(``min_new
_suggestions=0, min_deepen_suggestions=0``) 호출해 참조 무결성만
확인**하고, 개수 기준 게시 여부는 전적으로 ``check_gate``에 맡깁니다.
두 모듈의 기본값 자체는 건드리지 않았습니다 — 하한을 실제로 맞출지는
"게이트와 합의 후" 결정할 사항이라 (작업 지시 5절) 여기서는 변환기
호출부의 인자로만 그 결정을 반영합니다. 이 동작은
``test_analysis_converter.py::test_gate_publishes_below_validate_analysis_default_minimums``
로 고정돼 있습니다.

LLM 호출 없음, 결정적(deterministic) 변환.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata
from collections.abc import Sequence
from typing import Any, TypedDict

from career_compass_pipeline.aggregate import (
    area_to_domain_id,
    article_id_to_evidence_id,
    build_domains,
    deduplicate_evidence,
)
from career_compass_pipeline.analysis_validation import (
    AnalysisValidationError,
    validate_analysis,
)
from career_compass_pipeline.evidence import build_evidence_catalog
from career_compass_pipeline.experience_linker import link_suggestions
from career_compass_pipeline.proposal_validator import validate_proposals
from career_compass_pipeline.publishing_gate import GateResult, check_gate
from career_compass_pipeline.suggestion_wording import (
    analysis_wording_problems,
    strip_trailing_period,
)

JsonObject = dict[str, Any]

_SUGGESTION_ID_PREFIX = "sg-"
_SUGGESTION_ID_HASH_BYTES = 8  # → 16진수 16자. ``ev-`` 와 같은 길이입니다.
# 눈에 안 보이는데 바이트는 차지하는 것들 — 제로폭 공백·결합자·BOM·soft hyphen.
_INVISIBLE_RE = re.compile(r"[\u00ad\u200b-\u200f\u2028\u2029\ufeff]")


# ── 출력 타입 ──────────────────────────────────────────────────────────────────


class ConversionResult(TypedDict):
    """``convert_to_analysis`` 반환값."""

    analysis: JsonObject
    """조립된 Analysis dict. ``publish``가 False여도 내용은 채워져 있습니다
    (디버깅·리포트용). 디스크에 쓸지는 호출부가 ``publish`` 값으로 결정합니다."""

    publish: bool
    """True면 게시 대상. 참조 무결성이 깨졌거나 게이트 기준 미달이면 False."""

    validation_errors: list[str]
    """``validate_analysis`` 참조 무결성 오류 목록. 비어 있으면 통과."""

    wording_problems: list[str]
    """문구 형식 오류(#252) — 카드 위치와 함께. 게시를 막지 않습니다. 카드 한 장의
    끝맺음 때문에 조합 전체를 게시하지 않으면 안 되고, 고치는 자리는 갱신 PR 의 세션
    다시 쓰기입니다(``suggestion_wording`` 모듈 docstring)."""

    gate: GateResult | None
    """게이트 판단 결과. ``validation_errors``가 있으면 게이트를 돌리지
    않으므로 ``None``."""

    dropped_proposals_quote: list[JsonObject]
    """quote 근거 검증에서 근거가 0개가 돼 드롭된 원본 제안(생성기 출력 형식)."""

    dropped_evidence_quote: list[JsonObject]
    """quote 근거 검증에서 개별적으로 삭제된 근거 인용 (``proposal_validator.
    DroppedEvidence`` 형식)."""

    empty_new_experience: list[JsonObject]
    """유효 ``coversItemIds``가 0개인 신규 제안. 드롭되지 않고 결과에 그대로
    남아 있습니다 — 생성 품질을 보는 숫자입니다(#140). ``link_experience=False``
    면 이 단계를 안 돌려 항상 빈 리스트."""

    empty_deepen_experience: list[JsonObject]
    """유효 ``fromItemIds``가 0개인 심화 제안. ``empty_new_experience`` 와 같습니다."""


# ── id 부여 ───────────────────────────────────────────────────────────────────


def _normalize(text: str) -> str:
    """해시에 넣기 전에 공백과 유니코드 표현을 고릅니다.

    같은 제안이 재생성돼서 들여쓰기나 줄바꿈만 달라졌다면 같은 id 여야 합니다.
    뜻이 바뀌지 않는 차이로 id 가 흔들리면 이 방식을 쓰는 이유가 없어집니다.

    ``NFC`` 도 같은 이유입니다. 한글은 ``한`` 을 한 글자로도, 자모 셋으로도 적을
    수 있어서 눈으로는 같은데 바이트가 다릅니다. 제로폭 문자도 같습니다 —
    눈에 안 보이는 한 글자 때문에 **똑같아 보이는 제안이 다른 id** 를 받습니다.

    지금 게시본은 문자열 4,331개가 전부 NFC 이고 제로폭 문자도 0개라 이 두
    줄이 바꾸는 값은 없습니다. 없으면 언젠가 조용히 어긋나는 종류라 둡니다.
    """
    cleaned = _INVISIBLE_RE.sub("", unicodedata.normalize("NFC", text))
    return " ".join(cleaned.split())


def _content_id(kind: str, parts: Sequence[str]) -> str:
    """제안 내용에서 결정적 id 를 만듭니다.

    ``kind`` 를 함께 넣습니다. 신규와 심화가 우연히 같은 글을 갖더라도 서로
    다른 제안이라 id 가 갈려야 합니다.
    """
    joined = "\n".join([kind, *(_normalize(part) for part in parts)])
    digest = hashlib.blake2b(
        joined.encode("utf-8"), digest_size=_SUGGESTION_ID_HASH_BYTES
    ).hexdigest()
    return f"{_SUGGESTION_ID_PREFIX}{digest}"


def new_suggestion_id(title: str, steps: Sequence[str]) -> str:
    """``suggestions.new[]`` 의 id.

    **게시본의 id 가 지금 문구의 해시라는 보장은 없습니다.** #252 에서 게시본 624장의
    제목 칸을 다시 쓰면서 id 는 그대로 두었습니다 — 같은 프로젝트의 문구만 바뀐
    것이고, 그때는 ``/me`` 가 담아 둔 주소(``?picked=``)의 id 로 카드를 찾았습니다
    (담기는 #329 에서 뺐습니다). 그래서 다시 쓴 카드의 id 는 **다시 쓰기 전**
    문구의 해시입니다. 새로 변환한 카드도 id 는 **생성기 원문(끝 마침표
    포함)** 의 해시이고, 게시본에는 마침표를 뗀 문구가 실려 게시본 문구로 다시
    해시하면 맞지 않습니다. 이 함수는 새로 만드는 카드에만 쓰고, 게시본 id 를 이
    함수로 다시 매기지 않습니다(``run_backfill_suggestion_ids.py`` 를 돌리지 않습니다).
    """
    return _content_id("new", [title, *steps])


def deepen_suggestion_id(from_text: str, to_text: str, steps: Sequence[str]) -> str:
    """``suggestions.deepen[]`` 의 id. 게시본 id 와의 관계는 ``new_suggestion_id`` 와 같습니다."""
    return _content_id("deepen", [from_text, to_text, *steps])


# ── 필드 매핑 ─────────────────────────────────────────────────────────────────


def _flatten_corpus(areas: list[JsonObject]) -> list[JsonObject]:
    """여러 Area의 evidence를 하나의 corpus 목록으로 합칩니다.

    ``proposal_validator.build_corpus_index``가 ``article_id``로 색인하므로
    중복은 자동으로 정리됩니다 (첫 등장 우선).
    """
    corpus: list[JsonObject] = []
    for area in areas:
        corpus.extend(area.get("evidence") or [])
    return corpus


def _evidence_ids(raw: JsonObject) -> list[str]:
    """제안 하나가 인용한 글을 화면 근거 id 목록으로 만듭니다.

    ``deduplicate_evidence`` 를 거칩니다. 모델이 **같은 글을 두 번 인용**하는
    일이 실제로 있고, 그대로 실으면 화면이 같은 링크를 두 줄 그리고 "근거 2건"
    이라고 셉니다(#188). 도메인 쪽(``build_domains``)이 쓰는 함수와 같은 것을
    써서 두 경로가 갈리지 않게 합니다.
    """
    return [
        article_id_to_evidence_id(ev["article_id"])
        for ev in deduplicate_evidence(list(raw.get("evidence") or []))
    ]


def _map_new_suggestion(raw: JsonObject) -> JsonObject:
    """검증을 통과한 생성기 NewSuggestionDraft를 화면 ``NewSuggestion``으로 매핑."""
    raw_title = raw.get("title", "")
    raw_steps: list[str] = raw.get("steps") or []
    title = strip_trailing_period(raw_title)
    steps = [strip_trailing_period(step) for step in raw_steps]
    return {
        "id": new_suggestion_id(raw_title, raw_steps),
        "title": title,
        "body": raw.get("body", ""),
        "steps": steps,
        "domainId": area_to_domain_id({"id": raw.get("domainId", "")}),
        "coversItemIds": raw.get("coversItemIds") or [],
        "evidenceIds": _evidence_ids(raw),
    }


def _map_deepen_suggestion(raw: JsonObject) -> JsonObject:
    """검증을 통과한 생성기 DeepenSuggestionDraft를 화면 ``DeepenSuggestion``으로 매핑."""
    raw_from = raw.get("from", "")
    raw_to = raw.get("to", "")
    raw_steps: list[str] = raw.get("steps") or []
    from_text = strip_trailing_period(raw_from)
    to_text = strip_trailing_period(raw_to)
    steps = [strip_trailing_period(step) for step in raw_steps]
    return {
        "id": deepen_suggestion_id(raw_from, raw_to, raw_steps),
        "from": from_text,
        "to": to_text,
        "body": raw.get("body", ""),
        "steps": steps,
        "domainId": area_to_domain_id({"id": raw.get("domainId", "")}),
        "fromItemIds": raw.get("fromItemIds") or [],
        "evidenceIds": _evidence_ids(raw),
    }


def _ids(suggestions: list[JsonObject]) -> set[str]:
    return {s["id"] for s in suggestions}


def _drop_duplicate_ids(
    suggestions: list[JsonObject], *, seen: set[str] | None = None
) -> list[JsonObject]:
    """id 가 겹치는 제안을 하나만 남깁니다. 순서는 그대로입니다.

    id 가 내용에서 나오므로 여기서 걸리는 것은 **내용이 완전히 같은 제안**
    입니다. 같은 것을 두 장 그릴 이유가 없습니다.

    그냥 두면 조합이 통째로 빠집니다. ``_reject_duplicate_suggestion_ids`` 가
    검증 오류를 내고, 오류가 있으면 ``publish=False`` 로 떨어집니다. 제목
    슬러그를 쓰던 때에는 ``-2`` 꼬리표가 붙어 둘 다 살았으니, 고치지 않으면
    이 PR 이 **제안 하나 때문에 조합 하나를 잃는 길**을 새로 엽니다.

    모델이 같은 것을 두 번 내는 일은 실제로 있습니다 — 같은 글을 두 번 인용한
    제안이 107개였습니다(#188). 지금 게시본에 내용이 같은 제안 쌍은 0건이지만,
    0건이라는 것과 안 생긴다는 것은 다릅니다.
    """
    kept: list[JsonObject] = []
    known = set(seen or ())
    for suggestion in suggestions:
        if suggestion["id"] in known:
            continue
        known.add(suggestion["id"])
        kept.append(suggestion)
    return kept


# ── 핵심 변환 함수 ────────────────────────────────────────────────────────────


def convert_to_analysis(
    generator_output: JsonObject,
    areas: list[JsonObject],
    experience_catalog: JsonObject,
    *,
    generated_at: str,
    window_from: str,
    window_to: str,
    min_blog_evidence: int | None = None,
    min_new_suggestions_gate: int | None = None,
    link_experience: bool = True,
    posting_counts: dict[str, int] | None = None,
    posting_tokens: dict[str, list[str]] | None = None,
) -> ConversionResult:
    """생성기 출력 1장을 화면 Analysis로 변환하고 검증·게이트를 통과시킵니다.

    Args:
        generator_output: ``C_AN_SCHEMA.md``를 따르는 dict
            (``company``, ``job``, ``suggestions.new``, ``suggestions.deepen``).
        areas: 이 회사의 Area 전체 목록 (직무로 미리 거르지 않은 원본).
        experience_catalog: ``data/experience.json`` 전체.
        generated_at: Analysis의 ``generatedAt`` (ISO 8601).
        window_from: Analysis의 ``window.from`` (``YYYY-MM-DD``).
        window_to: Analysis의 ``window.to`` (``YYYY-MM-DD``).
        min_blog_evidence: 게이트 블로그 근거 최소 편수. 생략하면
            ``publishing_gate.DEFAULT_MIN_BLOG_EVIDENCE``.
        min_new_suggestions_gate: 게이트 신규 제안 최소 개수. 생략하면
            ``publishing_gate.DEFAULT_MIN_NEW_SUGGESTIONS``.
        link_experience: True면 ``experience_linker.link_suggestions``로
            카탈로그에 없는 경험 id를 지웁니다. 기본 True — 모듈 docstring
            "경험 연결" 참고.
        posting_counts: ``Area id → 매칭 공고 건수`` (``posting_counts.load_posting_counts``).
        posting_tokens: ``Area id → 공고 매칭 이름 토큰`` (``load_posting_tokens``).
            칩 이름에 토큰이 없으면 ``counts.job`` 을 붙이지 않습니다.
            생략하면 ``counts.job`` 을 넣지 않습니다.

    Returns:
        :class:`ConversionResult`. ``publish=False``인 경우에도 ``analysis``
        필드는 채워져 있으니 디버깅·리포트에 쓰되, 디스크에는 쓰지 마세요.
    """
    role: str = generator_output.get("job", {}).get("slug", "")

    domains = build_domains(
        areas, role, posting_counts=posting_counts, posting_tokens=posting_tokens
    )
    evidence_catalog = build_evidence_catalog(areas, role)

    # 2) quote 근거 검증 — 생성기 형식(new/deepen)을 proposal_validator가
    #    기대하는 형식(new/deep_dive)으로 잠깐 바꿔서 넣습니다.
    raw_suggestions = generator_output.get("suggestions") or {}
    corpus = _flatten_corpus(areas)
    quote_report = validate_proposals(
        {
            "new": raw_suggestions.get("new") or [],
            "deep_dive": raw_suggestions.get("deepen") or [],
        },
        corpus,
    )
    quote_validated_new = quote_report["proposals"]["new"]
    quote_validated_deepen = quote_report["proposals"]["deep_dive"]

    # 3~4) 필드 매핑 + id 부여
    mapped_new = _drop_duplicate_ids([_map_new_suggestion(r) for r in quote_validated_new])
    mapped_deepen = _drop_duplicate_ids(
        [_map_deepen_suggestion(r) for r in quote_validated_deepen], seen=_ids(mapped_new)
    )

    # 5) 경험 id 연결·검증 (기본 비활성 — 모듈 docstring "경험 연결은 기본 비활성" 참고)
    if link_experience:
        link_result = link_suggestions(
            {"new": mapped_new, "deepen": mapped_deepen}, experience_catalog
        )
        linked_new = link_result["new"]
        linked_deepen = link_result["deepen"]
        empty_new_experience = link_result["empty_new"]
        empty_deepen_experience = link_result["empty_deepen"]
    else:
        linked_new = mapped_new
        linked_deepen = mapped_deepen
        empty_new_experience = []
        empty_deepen_experience = []

    analysis: JsonObject = {
        "company": generator_output.get("company", {}),
        "job": generator_output.get("job", {}),
        "generatedAt": generated_at,
        "window": {"from": window_from, "to": window_to},
        "domains": domains,
        "suggestions": {"new": linked_new, "deepen": linked_deepen},
        "evidence": evidence_catalog,
    }

    # 6) 참조 무결성만 확인 — 개수 하한은 게이트에 맡깁니다 (모듈 docstring 참고).
    validation_errors: list[str] = []
    try:
        validate_analysis(
            analysis,
            experience_catalog,
            min_new_suggestions=0,
            min_deepen_suggestions=0,
        )
    except AnalysisValidationError as exc:
        message = str(exc)
        # "Invalid Analysis:\n- msg1\n- msg2" 형식을 줄 단위로 풀어 리포트하기 쉽게 합니다.
        validation_errors = [
            line.removeprefix("- ")
            for line in message.split("\n")
            if line.startswith("- ")
        ] or [message]

    gate_result: GateResult | None = None
    publish = False
    if not validation_errors:
        gate_kwargs: dict[str, int] = {}
        if min_blog_evidence is not None:
            gate_kwargs["min_blog_evidence"] = min_blog_evidence
        if min_new_suggestions_gate is not None:
            gate_kwargs["min_new_suggestions"] = min_new_suggestions_gate
        gate_result = check_gate(analysis, **gate_kwargs)
        publish = gate_result["publish"]

    return ConversionResult(
        analysis=analysis,
        publish=publish,
        validation_errors=validation_errors,
        wording_problems=analysis_wording_problems(analysis),
        gate=gate_result,
        dropped_proposals_quote=quote_report["dropped_proposals"],
        dropped_evidence_quote=quote_report["dropped_evidence"],
        empty_new_experience=empty_new_experience,
        empty_deepen_experience=empty_deepen_experience,
    )
