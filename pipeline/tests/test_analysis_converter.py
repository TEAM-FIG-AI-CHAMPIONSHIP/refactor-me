from __future__ import annotations

import json
from pathlib import Path

import pytest

from career_compass_pipeline.analysis_converter import (
    convert_to_analysis,
    deepen_suggestion_id,
    new_suggestion_id,
)
from career_compass_pipeline.analysis_validation import (
    AnalysisValidationError,
    validate_analysis,
)
from career_compass_pipeline.publishing_gate import check_gate

REPO_ROOT = Path(__file__).resolve().parents[2]
EXPERIENCE_PATH = REPO_ROOT / "data" / "experience.json"
GOLDEN_PATH = REPO_ROOT / "data" / "fixtures" / "oliveyoung" / "backend.json"


@pytest.fixture(scope="module")
def experience_catalog() -> dict:
    return json.loads(EXPERIENCE_PATH.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def golden_analysis() -> dict:
    return json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))


def _synthetic_areas() -> list[dict]:
    """근거 3건짜리 합성 Area 2개. quote 검증·경험 연결 테스트에 함께 쓴다."""
    return [
        {
            "id": "test-01",
            "area_name": "테스트 영역 1",
            "roles": ["backend"],
            "evidence": [
                {
                    "article_id": "art1",
                    "title": "제목1 키워드",
                    "url": "https://example.com/1",
                    "engineering_focus": "제목1 키워드 관련 상세 설명 텍스트입니다 재고 이벤트 처리",
                    "roles": ["backend"],
                },
                {
                    "article_id": "art2",
                    "title": "제목2 키워드",
                    "url": "https://example.com/2",
                    "engineering_focus": "제목2 키워드 관련 다른 설명 결제 재시도 로직",
                    "roles": ["backend"],
                },
            ],
        },
        {
            "id": "test-02",
            "area_name": "테스트 영역 2",
            "roles": ["backend"],
            "evidence": [
                {
                    "article_id": "art3",
                    "title": "제목3 키워드",
                    "url": "https://example.com/3",
                    "engineering_focus": "제목3 키워드 다룬 모니터링 대시보드 구축",
                    "roles": ["backend"],
                },
            ],
        },
    ]


def _synthetic_generator_output() -> dict:
    return {
        "company": {"slug": "testco", "name": "테스트컴퍼니"},
        "job": {"slug": "backend", "name": "서버·백엔드"},
        "suggestions": {
            "new": [
                {
                    "title": "재고 이벤트 파이프라인 만들어보기",
                    "body": "본문1",
                    "steps": ["step1"],
                    "domainId": "test-01",
                    "coversItemIds": ["async-queue"],
                    "evidence": [{"article_id": "art1", "quote": "재고 이벤트 처리"}],
                },
                {
                    # quote가 원문(engineering_focus)과 무관 → 근거 검증에서 삭제 → 드롭
                    "title": "결제 재시도 로직 실험",
                    "body": "본문2",
                    "steps": ["step1"],
                    "domainId": "test-01",
                    "coversItemIds": ["async-queue"],
                    "evidence": [{"article_id": "art2", "quote": "말도 안되는 근거 문장입니다"}],
                },
                {
                    # coversItemIds가 빈 배열 → 드롭되지 않고 그대로 통과한다
                    # (이슈 #140: 화면이 빈 배열을 "아직 빈 곳" 으로 그린다)
                    "title": "모니터링 대시보드 구축 실습",
                    "body": "본문3",
                    "steps": ["step1"],
                    "domainId": "test-02",
                    "coversItemIds": [],
                    "evidence": [{"article_id": "art3", "quote": "모니터링 대시보드 구축"}],
                },
            ],
            "deepen": [],
        },
    }


class TestSchemaMapping:
    def test_output_has_same_top_level_keys_as_golden_sample(
        self, experience_catalog, golden_analysis
    ):
        result = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
            min_blog_evidence=0,  # 합성 데이터는 근거가 3건뿐이라 게이트 임계값을 낮춤
        )
        assert set(result["analysis"].keys()) == set(golden_analysis.keys())

    def test_new_suggestion_has_same_keys_as_golden_sample(
        self, experience_catalog, golden_analysis
    ):
        result = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
            min_blog_evidence=0,
        )
        mapped = result["analysis"]["suggestions"]["new"]
        assert len(mapped) == 2  # 나머지 하나(결제 재시도)는 quote 검증에서 드롭됨
        assert set(mapped[0].keys()) == set(golden_analysis["suggestions"]["new"][0].keys())

    def test_domain_id_gets_dom_prefix(self, experience_catalog):
        result = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
            min_blog_evidence=0,
        )
        assert result["analysis"]["suggestions"]["new"][0]["domainId"] == "dom-test-01"


class TestQuoteValidationDropsProposal:
    def test_ungrounded_quote_drops_the_proposal(self, experience_catalog):
        result = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
            min_blog_evidence=0,
        )
        titles = [s["title"] for s in result["analysis"]["suggestions"]["new"]]
        assert "결제 재시도 로직 실험" not in titles
        dropped_titles = [p["title"] for p in result["dropped_proposals_quote"]]
        assert "결제 재시도 로직 실험" in dropped_titles


class TestExperienceLinkingKeepsEmptySuggestions:
    """경험 id가 0개인 제안도 남는다 — 이슈 #140.

    화면(#163)이 빈 배열을 "아직 빈 곳" 으로 읽어 정상적으로 그린다.
    드롭하면 그 조합이 게시 하한에 걸려 페이지가 통째로 사라질 수 있다.
    """

    def test_empty_covers_item_ids_keeps_suggestion(self, experience_catalog):
        result = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
            min_blog_evidence=0,
        )
        titles = [s["title"] for s in result["analysis"]["suggestions"]["new"]]
        assert "모니터링 대시보드 구축 실습" in titles
        assert [s["title"] for s in result["empty_new_experience"]] == [
            "모니터링 대시보드 구축 실습"
        ]


class TestExperienceLinkingStripsInvalidIds:
    def test_unknown_experience_id_is_stripped_not_dropped(self, experience_catalog):
        generator_output = _synthetic_generator_output()
        generator_output["suggestions"]["new"][2]["coversItemIds"] = ["존재하지-않는-경험-id"]

        result = convert_to_analysis(
            generator_output,
            _synthetic_areas(),
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
            min_blog_evidence=0,
        )
        kept = [
            s
            for s in result["analysis"]["suggestions"]["new"]
            if s["title"] == "모니터링 대시보드 구축 실습"
        ]
        assert len(kept) == 1
        assert kept[0]["coversItemIds"] == []
        empty_titles = [s["title"] for s in result["empty_new_experience"]]
        assert "모니터링 대시보드 구축 실습" in empty_titles


class TestGateDecidesPublish:
    def test_below_min_blog_evidence_does_not_publish(self, experience_catalog):
        # 합성 데이터는 근거가 3건뿐이라, 임계값을 4로 올리면 게시되지 않는다.
        result = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
            min_blog_evidence=4,
        )
        assert result["publish"] is False
        assert "below_min_blog_evidence" in result["gate"]["reasons"]

    def test_gate_publishes_below_validate_analysis_default_minimums(self, experience_catalog):
        """게이트·검증 하한 불일치 고정 테스트.

        신규 제안이 1개, 심화 제안이 0개인 조합은 ``validate_analysis``의
        기본 하한(신규 2, 심화 3)으로는 거부되지만, 게시 여부를 결정하는
        ``check_gate``는 신규 1개·블로그 근거 충분이면 게시로 판단한다.
        ``convert_to_analysis``는 이 경우를 게시로 처리해야 한다
        (analysis_converter 모듈 docstring "게이트·검증 하한 불일치" 참고).
        """
        areas = _synthetic_areas()
        # 게이트의 blog 근거 하한(5)을 넘기기 위해 근거 있는 영역을 추가한다.
        for i in range(4, 7):
            areas.append(
                {
                    "id": f"test-0{i}",
                    "area_name": f"테스트 영역 {i}",
                    "roles": ["backend"],
                    "evidence": [
                        {
                            "article_id": f"art{i}",
                            "title": f"제목{i} 키워드",
                            "url": f"https://example.com/{i}",
                            "engineering_focus": f"제목{i} 키워드에 관한 추가 근거 설명입니다",
                            "roles": ["backend"],
                        }
                    ],
                }
            )

        generator_output = _synthetic_generator_output()
        generator_output["suggestions"]["new"] = generator_output["suggestions"]["new"][:1]
        generator_output["suggestions"]["deepen"] = []

        result = convert_to_analysis(
            generator_output,
            areas,
            experience_catalog,
            generated_at="2026-09-16T00:00:00Z",
            window_from="2025-09-16",
            window_to="2026-09-16",
        )

        assert len(result["analysis"]["suggestions"]["new"]) == 1
        assert len(result["analysis"]["suggestions"]["deepen"]) == 0
        assert result["validation_errors"] == []
        assert result["gate"]["publish"] is True
        assert result["publish"] is True

        # 같은 Analysis를 validate_analysis 기본 하한으로 직접 검증하면 실패한다 —
        # 이것이 변환기가 min_new_suggestions=0으로 호출하는 이유다.
        with pytest.raises(AnalysisValidationError):
            validate_analysis(result["analysis"], experience_catalog)


class TestGoldenSampleSmoke:
    """실제 골든 샘플이 검증·게이트를 그대로 통과하는지 확인 (회귀 방지)."""

    def test_golden_sample_passes_validate_analysis(self, golden_analysis, experience_catalog):
        validate_analysis(golden_analysis, experience_catalog)  # raise하지 않으면 통과

    def test_golden_sample_passes_gate(self, golden_analysis):
        result = check_gate(golden_analysis)
        assert result["publish"] is True
        assert result["reasons"] == []


_CONVERT_KWARGS = {
    "generated_at": "2026-09-16T00:00:00Z",
    "window_from": "2025-09-16",
    "window_to": "2026-09-16",
    "min_blog_evidence": 0,  # 합성 데이터는 근거가 3건뿐이라 게이트 임계값을 낮춤
}


class TestDuplicateEvidenceCitation:
    """모델이 같은 글을 두 번 인용해도 근거 id 는 하나만 남는다 (#188).

    전에는 모델이 준 배열을 그대로 실어서, 화면이 같은 링크를 두 줄 그리고
    "근거 2건" 이라고 셌습니다. 게시본 107개 제안이 그 상태였습니다.
    """

    def _output_with_repeated_citation(self, times: int) -> dict:
        output = _synthetic_generator_output()
        output["suggestions"]["new"] = [output["suggestions"]["new"][0]]
        output["suggestions"]["new"][0]["evidence"] = [
            {"article_id": "art1", "quote": "재고 이벤트 처리"} for _ in range(times)
        ]
        return output

    def test_same_article_cited_twice_becomes_one_id(self, experience_catalog):
        result = convert_to_analysis(
            self._output_with_repeated_citation(2),
            _synthetic_areas(),
            experience_catalog,
            **_CONVERT_KWARGS,
        )
        ids = result["analysis"]["suggestions"]["new"][0]["evidenceIds"]
        assert ids == ["ev-art1"]

    def test_same_article_cited_three_times_becomes_one_id(self, experience_catalog):
        result = convert_to_analysis(
            self._output_with_repeated_citation(3),
            _synthetic_areas(),
            experience_catalog,
            **_CONVERT_KWARGS,
        )
        assert result["analysis"]["suggestions"]["new"][0]["evidenceIds"] == ["ev-art1"]

    def test_distinct_articles_keep_order_and_count(self, experience_catalog):
        """중복만 뺍니다 — 서로 다른 글은 순서 그대로 남아야 합니다."""
        output = _synthetic_generator_output()
        output["suggestions"]["new"] = [output["suggestions"]["new"][0]]
        output["suggestions"]["new"][0]["evidence"] = [
            {"article_id": "art3", "quote": "모니터링 대시보드 구축"},
            {"article_id": "art1", "quote": "재고 이벤트 처리"},
            {"article_id": "art3", "quote": "모니터링 대시보드 구축"},
        ]
        result = convert_to_analysis(
            output, _synthetic_areas(), experience_catalog, **_CONVERT_KWARGS
        )
        assert result["analysis"]["suggestions"]["new"][0]["evidenceIds"] == [
            "ev-art3",
            "ev-art1",
        ]


class TestSuggestionIdComesFromContent:
    """제안 id 는 **내용**에서 나옵니다 (#192).

    전에는 ``sg-{제목 슬러그}`` 였는데 한국어 제목은 ASCII 로 남는 글자가 없어
    ``sg-suggestion`` 으로 폴백했고, ``-2``·``-3`` 은 그 파일에서 몇 번째로
    나왔는지였습니다. 제안이 하나 늘거나 빠지면 같은 id 가 다른 카드에
    붙었습니다 — 실제 전량 재생성(``28b3fa2``) 앞뒤 71조합에서 살아남은 id
    122개가 **하나도 빠짐없이** 다른 제안을 가리켰습니다.
    """

    def test_same_content_gives_same_id(self):
        assert new_suggestion_id("재고 이벤트 파이프라인", ["가", "나"]) == new_suggestion_id(
            "재고 이벤트 파이프라인", ["가", "나"]
        )

    def test_different_content_gives_different_id(self):
        base = new_suggestion_id("재고 이벤트 파이프라인", ["가", "나"])
        assert base != new_suggestion_id("결제 재시도 로직", ["가", "나"])
        assert base != new_suggestion_id("재고 이벤트 파이프라인", ["가", "다"])

    def test_new_and_deepen_do_not_collide(self):
        """신규와 심화는 글이 같아도 서로 다른 제안입니다."""
        assert new_suggestion_id("같은 글", ["가"]) != deepen_suggestion_id(
            "같은 글", "같은 글", ["가"]
        )

    def test_whitespace_only_difference_keeps_id(self):
        """줄바꿈·들여쓰기가 달라졌다고 담아 둔 것이 끊기면 안 됩니다."""
        assert new_suggestion_id("  재고   이벤트 ", ["가"]) == new_suggestion_id(
            "재고 이벤트", ["가"]
        )

    def test_id_shape_matches_evidence_ids(self, experience_catalog):
        """``ev-{16진수 16자}`` 와 같은 모양입니다."""
        result = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            **_CONVERT_KWARGS,
        )
        for suggestion in result["analysis"]["suggestions"]["new"]:
            assert suggestion["id"].startswith("sg-")
            digest = suggestion["id"].removeprefix("sg-")
            assert len(digest) == 16
            int(digest, 16)

    def test_dropping_a_suggestion_does_not_shift_other_ids(self, experience_catalog):
        """**이 이슈의 핵심입니다.**

        앞 제안이 빠져도 뒤 제안의 id 가 그대로여야 합니다. 등장 순서가 id 에
        들어가던 때에는 여기서 밀렸습니다.
        """
        full = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            **_CONVERT_KWARGS,
        )["analysis"]["suggestions"]["new"]

        trimmed_output = _synthetic_generator_output()
        del trimmed_output["suggestions"]["new"][0]
        trimmed = convert_to_analysis(
            trimmed_output, _synthetic_areas(), experience_catalog, **_CONVERT_KWARGS
        )["analysis"]["suggestions"]["new"]

        by_title = {s["title"]: s["id"] for s in full}
        for suggestion in trimmed:
            assert suggestion["id"] == by_title[suggestion["title"]]


class TestIdenticalSuggestionsDoNotSinkTheCombination:
    """내용이 같은 제안이 둘이면 **하나만 남깁니다.**

    id 가 내용에서 나오므로 그대로 두면 id 가 겹치고,
    ``_reject_duplicate_suggestion_ids`` 가 검증 오류를 내고, 오류가 있으면
    ``publish=False`` 로 떨어집니다. 제목 슬러그를 쓰던 때에는 ``-2`` 가 붙어
    둘 다 살았으니, 이 방어가 없으면 제안 하나 때문에 조합 하나를 잃습니다.
    """

    def _duplicated_output(self) -> dict:
        output = _synthetic_generator_output()
        first = output["suggestions"]["new"][0]
        output["suggestions"]["new"].append(json.loads(json.dumps(first)))
        return output

    def test_duplicate_is_dropped_not_the_whole_combination(self, experience_catalog):
        result = convert_to_analysis(
            self._duplicated_output(),
            _synthetic_areas(),
            experience_catalog,
            **_CONVERT_KWARGS,
        )
        new_suggestions = result["analysis"]["suggestions"]["new"]
        ids = [s["id"] for s in new_suggestions]
        assert len(ids) == len(set(ids))
        titles = [s["title"] for s in new_suggestions]
        assert titles.count("재고 이벤트 파이프라인 만들어보기") == 1

    def test_publish_is_not_blocked_by_the_duplicate(self, experience_catalog):
        """이 방어의 목적입니다 — 게시가 막히면 안 됩니다."""
        result = convert_to_analysis(
            self._duplicated_output(),
            _synthetic_areas(),
            experience_catalog,
            **_CONVERT_KWARGS,
        )
        baseline = convert_to_analysis(
            _synthetic_generator_output(),
            _synthetic_areas(),
            experience_catalog,
            **_CONVERT_KWARGS,
        )
        assert result["publish"] == baseline["publish"]


def test_trailing_periods_are_stripped_but_id_keeps_generator_text(experience_catalog):
    """화면 칸에는 마침표를 찍지 않습니다(#252). id 는 생성기 출력 그대로 매겨서, 같은
    생성 결과를 다시 변환해도 예전 id 가 나옵니다 — 담아 둔 주소가 끊기지 않습니다."""
    output = _synthetic_generator_output()
    card = output["suggestions"]["new"][0]
    card["title"] += "."
    card["steps"] = ["재고 이벤트를 큐에 넣는다."]
    result = convert_to_analysis(
        output,
        _synthetic_areas(),
        experience_catalog,
        generated_at="2026-09-16T00:00:00Z",
        window_from="2025-09-16",
        window_to="2026-09-16",
    )
    mapped = result["analysis"]["suggestions"]["new"][0]
    assert mapped["title"] == "재고 이벤트 파이프라인 만들어보기"
    assert mapped["steps"] == ["재고 이벤트를 큐에 넣는다"]
    assert mapped["id"] == new_suggestion_id(card["title"], card["steps"])
    # 마침표는 뗀 뒤라 이 카드에는 문구 오류가 없습니다
    assert not any(p.startswith("new[0]") for p in result["wording_problems"])


def test_wording_problems_do_not_block_publish(experience_catalog):
    """끝맺음이 틀린 카드가 있어도 조합은 게시됩니다. 어느 카드인지는 알립니다."""
    output = _synthetic_generator_output()
    output["suggestions"]["new"][0]["title"] = "재고 이벤트 파이프라인"
    result = convert_to_analysis(
        output,
        _synthetic_areas(),
        experience_catalog,
        generated_at="2026-09-16T00:00:00Z",
        window_from="2025-09-16",
        window_to="2026-09-16",
    )
    assert result["validation_errors"] == []
    assert result["publish"] is True
    assert (
        'new[0] "재고 이벤트 파이프라인": title 끝맺음이 ~기 가 아님: …재고 이벤트 파이프라인'
        in result["wording_problems"]
    )
