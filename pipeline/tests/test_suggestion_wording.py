"""suggestion_wording — 제안 카드 문구 형식 검사(#252)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from career_compass_pipeline.suggestion_wording import (
    analysis_wording_problems,
    strip_trailing_period,
    wording_problems,
)

ROOT = Path(__file__).resolve().parents[2]


def test_rewritten_cards_pass() -> None:
    errors, warnings = wording_problems(
        "deepen",
        {
            "from": "Storybook으로 공통 컴포넌트 라이브러리를 만들어 봤다면",
            "to": "합성 컴포넌트를 Figma Variant 대신 Slot 구조로 설계하고, Code Connect로 컴포넌트에 코드 스니펫을 매핑하기",
            "steps": ["Slot 구조로 설계한다"],
        },
    )
    assert errors == [] and warnings == []
    errors, _ = wording_problems("new", {"title": "MCP 서버 만들기", "steps": []})
    assert errors == []


@pytest.mark.parametrize(
    ("kind", "card", "expected"),
    [
        ("new", {"title": "문서 검색 MCP 서버"}, "title 끝맺음"),
        ("deepen", {"from": "RAG 챗봇을 만들어 봤다", "to": "비교하기"}, "from 끝맺음"),
        ("deepen", {"from": "만들어 봤다면", "to": "정확도를 비교한다"}, "to 끝맺음"),
        ("deepen", {"from": "만들어 봤다면", "to": "정확도를 비교하기."}, "to 끝 마침표"),
        ("new", {"title": "KoBART(gec_kr)로 교정하기"}, "title 괄호"),
        ("new", {"title": "교정하기", "steps": ["모델을 불러온다."]}, "steps[0] 끝 마침표"),
    ],
)
def test_errors(kind: str, card: dict, expected: str) -> None:
    errors, _ = wording_problems(kind, card)
    assert any(message.startswith(expected) for message in errors), errors


def test_warnings_do_not_block() -> None:
    errors, warnings = wording_problems(
        "deepen",
        {
            "from": "게시글에 created_at 같은 날짜 컬럼을 두고 CRUD API를 만들어 봤다면",
            "to": "A를 만들고, B를 붙이고, C를 비교하기",
        },
    )
    assert errors == []
    assert any("snake_case" in w for w in warnings)
    assert any("덩어리 3개" in w for w in warnings)


@pytest.mark.parametrize(
    "to",
    [
        "임계값을 0.5, 0.7, 0.85로 바꿔 가며, 정확도를 비교하기",
        # 한컴/데이터·AI — 영문 이름 나열을 덩어리 셋으로 세던 오탐(#334)
        "이미지 질의는 VLM, 짧은 분류는 SLM, 긴 추론은 대형 LLM으로 갈라 보내는 계층 만들기",
    ],
)
def test_number_and_latin_list_commas_are_not_chunks(to: str) -> None:
    _, warnings = wording_problems("deepen", {"from": "만들어 봤다면", "to": to})
    assert warnings == []


def test_connective_ending_commas_are_chunks() -> None:
    """`…적용해,` 같은 -아/-어 어미도 덩어리 경계입니다 — 연결 어미 몇 개만 세면 놓칩니다."""
    _, warnings = wording_problems(
        "deepen", {"from": "만들어 봤다면", "to": "A에 B를 적용해, C를 나눠, D를 비교하기"}
    )
    assert any("덩어리 3개" in w for w in warnings)


def test_strip_trailing_period() -> None:
    assert strip_trailing_period("비교한다.") == "비교한다"
    assert strip_trailing_period("비교한다. ") == "비교한다"
    assert strip_trailing_period("Node.js 쓰기") == "Node.js 쓰기"


def test_published_cards_have_no_wording_errors() -> None:
    """게시본은 #252 에서 다시 썼으므로 오류가 하나도 없어야 합니다."""
    # `merge_rewrite --apply` 의 게시 기준과 같은 함수를 봅니다 — 막는 자리 둘이 어긋나지 않게.
    found = []
    for path in sorted((ROOT / "data" / "published").glob("*/*.json")):
        analysis = json.loads(path.read_text(encoding="utf-8"))
        found += [
            f"{path.parent.name}/{path.stem} {m}" for m in analysis_wording_problems(analysis)
        ]
    assert found == []


def test_snake_case_with_attached_particle_is_caught() -> None:
    """파이썬 `\\b` 는 한글도 낱말 글자로 봐서 `slave_net_timeout을` 을 못 잡았습니다(#334)."""
    _, warnings = wording_problems(
        "deepen", {"from": "만들어 봤다면", "to": "slave_net_timeout을 바꿔 가며 측정하기"}
    )
    assert any("slave_net_timeout" in w for w in warnings)


@pytest.mark.parametrize(
    "title",
    [
        "로그 수집기",
        "SQL 생성기",
        "문서 요약기",
        "형태소 분석기",
        "상품 추천기",
        "문서 검색기",
        "데이터 동기",
    ],
)
def test_tool_noun_ending_in_gi_is_an_error(title: str) -> None:
    errors, _ = wording_problems("new", {"title": title})
    assert any("명사로 끝남" in e for e in errors), errors


@pytest.mark.parametrize("title", ["로그 수집기 만들기", "지연 시간 측정하기", "알려 주기", "재기"])
def test_verb_endings_pass(title: str) -> None:
    errors, _ = wording_problems("new", {"title": title})
    assert errors == []


def test_trailing_space_and_repeated_periods() -> None:
    errors, _ = wording_problems("new", {"title": "MCP 서버 만들기 "})
    assert errors == []
    assert strip_trailing_period("비교하기.. ") == "비교하기"


def test_deepen_label_is_position_only() -> None:
    """심화는 칸이 둘이라 위치만 둡니다 — from 오류에 to 문장이 붙어 보이지 않게."""
    found = analysis_wording_problems(
        {"suggestions": {"new": [], "deepen": [{"from": "만들었다", "to": "비교하기"}]}}
    )
    assert found == ["deepen[0]: from 끝맺음이 ~봤다면 가 아님: …만들었다"]
