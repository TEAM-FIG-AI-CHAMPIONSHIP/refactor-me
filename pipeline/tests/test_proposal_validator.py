"""proposal_validator 단위 테스트.

검증 축:
 - _tokenize: 공백·구두점 분리, 길이 필터
 - _overlap_ratio: 부분 문자열 포함, 한국어 복합어
 - build_corpus_index: article_id 색인, 중복 처리
 - is_engineering_focus_valid: 정상/틀린 근거 판별 (title 겹침)
 - is_quote_grounded: quote 겹침, content 우선 사용
 - validate_proposal: 레이어 1~3 순차 적용, 드롭 사유
 - validate_proposals: new + deep_dive 통합, 통계 리포트

fixture 데이터는 팀원이 제공한 실제 쏘카 데이터를 기반으로 합니다.
"""

from __future__ import annotations

from career_compass_pipeline.proposal_validator import (
    build_corpus_index,
    is_quote_grounded,
    validate_proposal,
    validate_proposals,
)

# ── 픽스처 ─────────────────────────────────────────────────────────────────────

# 실제 쏘카 데이터 기반 정상 evidence
_EV_SOCAR_DESIGN = {
    "article_id": "40ca85f39b5dc7ec",
    "title": "쏘카 디자인 시스템 2.0 개발기 2편: 기술로 굴리기(웹)",
    "engineering_focus": (
        "디자인 시스템(쏘카프레임 2.0) 컴포넌트를 UI·상태 결합도에 따라 "
        "Hook 중심 또는 객체(정책 로직)+Hook 어댑터로 분리하는 아키텍처를 설계하고 "
        "소비 환경의 트리쉐이킹을 기준으로 패키지 번들 구조를 잡았으며, "
        "Figma-to-code LLM 변환 품질이 프롬프트가 아니라 고정된 Instructions와 "
        "Figma 슬롯·상태 설계에 좌우된다는 것을 확인한 개발기."
    ),
}

# 팀원이 제공한 틀린 근거 샘플 — engineering_focus가 실제 글과 완전히 다른 주제
_EV_SOCAR_WRONG = {
    "article_id": "40ca85f39b5dc7ec",
    "title": "쏘카 디자인 시스템 2.0 개발기 2편: 기술로 굴리기(웹)",
    "engineering_focus": (
        "Kafka 기반 실시간 이벤트 스트리밍 파이프라인을 도입해 초당 10만 건의 "
        "결제 이벤트를 처리하고 Redis로 중복 결제를 방지한 사례."
    ),
}

_EV_BLUETOOTH = {
    "article_id": "0a93ce2313cbe4b3",
    "title": "쏘카프레임 - 블루투스 모듈",
    "engineering_focus": (
        "차량·일레클·따릉이 등 여러 이동수단의 파편화된 플랫폼 블루투스 API를 추상화하기 위해 "
        "BluetoothSpec과 BluetoothHandle을 분리해 설계한 모듈."
    ),
}

_VALID_CORPUS = [_EV_SOCAR_DESIGN, _EV_BLUETOOTH]


def _proposal(title: str, evidence: list[dict]) -> dict:
    return {"title": title, "description": "...", "evidence": evidence}


def _ev_ref(article_id: str, quote: str) -> dict:
    return {"article_id": article_id, "quote": quote}


# ── _tokenize (내부 함수 간접 검증) ───────────────────────────────────────────


# ── 제목이 focus 와 안 겹쳐도 통과 (#150 회귀) ────────────────────────────────

_EV_METAPHOR_TITLE = {
    "article_id": "7a99d5a5091dbd3c",
    "title": "달리는 기차 바퀴 칠하기: 7년만의 컬러 시스템 업데이트",
    "engineering_focus": (
        "7년 된 멀티플랫폼 컬러 시스템을 무중단 교체하기 위해 Style Dictionary 기반 "
        "토큰 코드젠, Shadow DOM·Variable Collection, 모노레포 전파와 Server Driven "
        "UI 버전별 역매핑으로 하위 호환성을 유지했다."
    ),
}

_EV_ENGLISH_TITLE = {
    "article_id": "cce16e5ecc4b8ef6",
    "title": "es-toolkit: How a Small Internal Library Became a Global Project",
    "engineering_focus": (
        "lodash의 레거시 방어 코드와 ESM 미지원으로 인한 트리쉐이킹 한계를 해결하기 "
        "위해, 브라우저 네이티브 함수를 활용하고 80% 이상 사용 사례에 최적화한 경량 "
        "유틸리티 라이브러리 es-toolkit을 만들었다."
    ),
}


def test_metaphorical_title_does_not_drop_evidence() -> None:
    """은유적 제목이라 title 토큰이 focus 와 안 겹쳐도 인용은 살아남습니다."""
    index = build_corpus_index([_EV_METAPHOR_TITLE])
    proposal = _proposal(
        "색 체계 옮기기",
        [_ev_ref("7a99d5a5091dbd3c", "Style Dictionary 기반 토큰 코드젠")],
    )
    result = validate_proposal(proposal, index)
    assert result["kept"] is True
    assert result["dropped_evidence"] == []


def test_english_title_with_korean_focus_does_not_drop_evidence() -> None:
    """영문 제목 + 한글 요약은 title 겹침이 구조적으로 불가능했습니다."""
    index = build_corpus_index([_EV_ENGLISH_TITLE])
    proposal = _proposal(
        "트리쉐이킹되는 유틸 패키지",
        [_ev_ref("cce16e5ecc4b8ef6", "브라우저 네이티브 함수를 활용하고")],
    )
    result = validate_proposal(proposal, index)
    assert result["kept"] is True
    assert result["dropped_evidence"] == []


# ── build_corpus_index ─────────────────────────────────────────────────────────


def test_build_corpus_index_keys() -> None:
    index = build_corpus_index(_VALID_CORPUS)
    assert set(index.keys()) == {"40ca85f39b5dc7ec", "0a93ce2313cbe4b3"}


def test_build_corpus_index_dedup_first_wins() -> None:
    """같은 article_id가 두 번 등장하면 첫 번째가 유지됩니다."""
    corpus = [
        {"article_id": "dup", "title": "First", "engineering_focus": "A"},
        {"article_id": "dup", "title": "Second", "engineering_focus": "B"},
    ]
    index = build_corpus_index(corpus)
    assert index["dup"]["title"] == "First"


def test_build_corpus_index_empty() -> None:
    assert build_corpus_index([]) == {}


def test_build_corpus_index_skips_missing_id() -> None:
    corpus = [{"title": "no id", "engineering_focus": "x"}]
    assert build_corpus_index(corpus) == {}


# ── is_quote_grounded ─────────────────────────────────────────────────────────


def test_quote_grounded_against_engineering_focus() -> None:
    """quote의 핵심 어구가 engineering_focus에 포함되면 통과합니다."""
    index = build_corpus_index([_EV_SOCAR_DESIGN])
    quote = "Hook 어댑터로 분리하는 아키텍처를 설계하고"
    assert is_quote_grounded(quote, "40ca85f39b5dc7ec", index) is True


def test_fabricated_quote_rejected() -> None:
    """실제 글과 무관한 fabricated quote는 탈락합니다."""
    index = build_corpus_index([_EV_SOCAR_DESIGN])
    fake_quote = "Kafka 스트리밍으로 결제 이벤트를 처리했습니다"
    assert is_quote_grounded(fake_quote, "40ca85f39b5dc7ec", index) is False


def test_unknown_article_id_returns_false() -> None:
    index = build_corpus_index([_EV_SOCAR_DESIGN])
    assert is_quote_grounded("any quote", "nonexistent-id", index) is False


def test_empty_quote_returns_false() -> None:
    index = build_corpus_index([_EV_SOCAR_DESIGN])
    assert is_quote_grounded("", "40ca85f39b5dc7ec", index) is False


def test_content_by_id_takes_priority() -> None:
    """content_by_id가 있으면 engineering_focus 대신 전문을 대조합니다."""
    index = build_corpus_index([_EV_SOCAR_DESIGN])
    # engineering_focus에는 없지만 content에만 있는 문장
    content_by_id = {"40ca85f39b5dc7ec": "이것은 전문에만 있는 특별한 내용입니다"}
    quote = "전문에만 있는 특별한 내용"
    # content 없으면 실패
    assert is_quote_grounded(quote, "40ca85f39b5dc7ec", index) is False
    # content 있으면 성공
    assert is_quote_grounded(quote, "40ca85f39b5dc7ec", index, content_by_id) is True


# ── validate_proposal ─────────────────────────────────────────────────────────


def test_all_valid_evidence_kept() -> None:
    index = build_corpus_index(_VALID_CORPUS)
    proposal = _proposal(
        "훅 어댑터 구조 만들기",
        [_ev_ref("40ca85f39b5dc7ec", "Hook 어댑터로 분리하는 아키텍처를 설계하고")],
    )
    result = validate_proposal(proposal, index)
    assert result["kept"] is True
    assert len(result["proposal"]["evidence"]) == 1
    assert result["dropped_evidence"] == []


def test_unknown_article_id_dropped_with_reason() -> None:
    index = build_corpus_index(_VALID_CORPUS)
    proposal = _proposal(
        "없는 글 인용",
        [_ev_ref("nonexistent-000", "어떤 인용문")],
    )
    result = validate_proposal(proposal, index)
    assert result["kept"] is False
    assert result["dropped_evidence"][0]["reason"] == "unknown_article_id"


def test_wrong_focus_still_dropped_by_quote_layer() -> None:
    """틀린 근거(Kafka) focus 의 인용은 레이어 2(quote 겹침)가 잡습니다.

    title 겹침 레이어를 뺀 뒤에도(#150) 할루시네이션이 통과하지 않는다는
    확인입니다 — 엉뚱한 focus 에서 뽑은 quote 는 근거를 얻지 못합니다.
    """
    index = build_corpus_index([_EV_SOCAR_WRONG])
    proposal = _proposal(
        "틀린 근거 인용",
        [_ev_ref("40ca85f39b5dc7ec", "Hook 어댑터")],
    )
    result = validate_proposal(proposal, index)
    assert result["kept"] is False
    assert result["dropped_evidence"][0]["reason"] == "quote_not_grounded"


def test_fabricated_quote_dropped() -> None:
    """실재하지 않는 quote는 삭제됩니다."""
    index = build_corpus_index([_EV_SOCAR_DESIGN])
    proposal = _proposal(
        "fabricated quote 포함 제안",
        [_ev_ref("40ca85f39b5dc7ec", "Kafka로 결제 스트리밍을 구성했습니다")],
    )
    result = validate_proposal(proposal, index)
    assert result["kept"] is False
    assert result["dropped_evidence"][0]["reason"] == "quote_not_grounded"


def test_mixed_evidence_partial_drop() -> None:
    """유효 근거와 무효 근거가 섞이면 유효한 것만 남습니다."""
    index = build_corpus_index(_VALID_CORPUS)
    proposal = _proposal(
        "혼합 제안",
        [
            _ev_ref("40ca85f39b5dc7ec", "Hook 어댑터로 분리하는 아키텍처를 설계하고"),
            _ev_ref("nonexistent-000", "없는 글 인용"),
        ],
    )
    result = validate_proposal(proposal, index)
    assert result["kept"] is True
    assert len(result["proposal"]["evidence"]) == 1
    assert len(result["dropped_evidence"]) == 1


def test_proposal_with_no_evidence_dropped() -> None:
    index = build_corpus_index(_VALID_CORPUS)
    proposal = _proposal("근거 없는 제안", [])
    result = validate_proposal(proposal, index)
    assert result["kept"] is False


# ── validate_proposals (통합) ─────────────────────────────────────────────────


def test_validate_proposals_all_valid() -> None:
    proposals = {
        "new": [
            _proposal("제안1", [_ev_ref("40ca85f39b5dc7ec", "Hook 어댑터로 분리하는 아키텍처를")]),
        ],
        "deep_dive": [
            _proposal("심화1", [_ev_ref("0a93ce2313cbe4b3", "BluetoothSpec과 BluetoothHandle을 분리해")]),
        ],
    }
    report = validate_proposals(proposals, _VALID_CORPUS)
    assert len(report["proposals"]["new"]) == 1
    assert len(report["proposals"]["deep_dive"]) == 1
    assert report["stats"]["dropped_proposals"] == 0
    assert report["stats"]["dropped_evidence"] == 0


def test_validate_proposals_drops_invalid() -> None:
    proposals = {
        "new": [
            _proposal("유효 제안", [_ev_ref("40ca85f39b5dc7ec", "Hook 어댑터로 분리하는 아키텍처를")]),
            _proposal("무효 제안", [_ev_ref("ghost-id", "없는 인용")]),
        ],
        "deep_dive": [],
    }
    report = validate_proposals(proposals, _VALID_CORPUS)
    assert len(report["proposals"]["new"]) == 1
    assert report["stats"]["kept_proposals"] == 1
    assert report["stats"]["dropped_proposals"] == 1


def test_validate_proposals_stats_accurate() -> None:
    proposals = {
        "new": [
            _proposal(
                "혼합",
                [
                    _ev_ref("40ca85f39b5dc7ec", "Hook 어댑터로 분리하는 아키텍처를"),
                    _ev_ref("nonexistent", "없는 인용"),
                ],
            ),
        ],
        "deep_dive": [],
    }
    report = validate_proposals(proposals, _VALID_CORPUS)
    assert report["stats"]["total_proposals"] == 1
    assert report["stats"]["kept_proposals"] == 1
    assert report["stats"]["total_evidence"] == 2
    assert report["stats"]["kept_evidence"] == 1
    assert report["stats"]["dropped_evidence"] == 1


def test_validate_proposals_empty_corpus_drops_all() -> None:
    proposals = {
        "new": [_proposal("제안", [_ev_ref("40ca85f39b5dc7ec", "인용")])],
        "deep_dive": [],
    }
    report = validate_proposals(proposals, [])
    assert report["stats"]["dropped_proposals"] == 1
    assert len(report["dropped_proposals"]) == 1


def test_validate_proposals_result_type_fields() -> None:
    """반환값이 ValidationReport의 모든 키를 가집니다."""
    report = validate_proposals({"new": [], "deep_dive": []}, [])
    assert set(report.keys()) == {
        "proposals", "dropped_proposals", "dropped_evidence", "stats"
    }


def test_validate_proposals_with_wrong_engineering_focus() -> None:
    """틀린 근거(팀원 제공 샘플)가 포함된 corpus로 검증하면 해당 제안이 드롭됩니다."""
    # corpus에 틀린 engineering_focus를 가진 항목만 있는 경우
    proposals = {
        "new": [
            _proposal(
                "틀린 근거 포함 제안",
                [_ev_ref("40ca85f39b5dc7ec", "Hook 어댑터")],
            ),
        ],
        "deep_dive": [],
    }
    report = validate_proposals(proposals, [_EV_SOCAR_WRONG])
    assert report["stats"]["dropped_proposals"] == 1
    assert report["dropped_evidence"][0]["reason"] == "quote_not_grounded"
