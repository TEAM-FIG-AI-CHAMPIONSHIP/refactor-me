from __future__ import annotations

from career_compass_pipeline.related_sections import extracted_from_related

POSTS = [
    "자연어로 대시보드 핵심 변화 요약하기: Hive Axyl Plugin 활용 3편 ChatGPT에 Hive Axyl Plugin을 설치하면",
    "게임은 앞으로 누가, 몇 명이 만들게 될까? 유니코드27 개발 이야기를 들려 드립니다",
    "BigQuery에서 애널리틱스 원본 데이터 조회하기 원본 데이터를 직접 보고 싶을 때 쓰는 방법",
]
# 실제 컴투스처럼 영역 안에는 분류 표시("Tech")가 끼어 있고, "관련글" 제목은 영역 밖에 있다
RELATED = " ".join(f"Tech {post}" for post in POSTS)


def test_widget_extraction_is_caught() -> None:
    """추출 결과가 관련글 영역 글이면 잡습니다. 앞머리 제목, 분류 표시, 글머리표 차이는 무시합니다."""
    content = "관련글\n" + "\n- ".join(POSTS)
    assert extracted_from_related(content, [RELATED])


def test_real_body_is_not_caught() -> None:
    content = (
        "전체 지표에서 변화를 찾은 뒤에는 관련 이용자 집단을 분석 대상으로 고정하고, "
        "그 집단의 구매 리텐션을 본다. 세그먼트를 만들 때는 기간과 조건을 먼저 정하고, "
        "자연어로 물어본 결과를 표로 받아 지난 기간과 견준다."
    )
    assert not extracted_from_related(content, [RELATED])


def test_body_that_quotes_one_related_title_is_not_caught() -> None:
    """본문이 관련글 제목 하나를 인용해도 조각 하나만 겹치면 관련글로 보지 않습니다."""
    content = (
        "지난 글 이후로 많은 질문을 받았다. 이번에는 다른 이야기를 해 보려 한다. "
        + POSTS[0]
        + " 이 글에서는 플러그인을 설치한 뒤 실제 업무에서 어떻게 쓰는지, 팀이 겪은 문제와 해결 과정을 차례로 적는다."
    )
    assert not extracted_from_related(content, [RELATED])


def test_no_related_section_means_no_change() -> None:
    assert not extracted_from_related("관련글\n" + "\n".join(POSTS), [])


def test_too_short_extraction_is_not_judged() -> None:
    assert not extracted_from_related("관련글 자연어로", [RELATED])
