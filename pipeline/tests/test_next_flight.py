from __future__ import annotations

import json

from career_compass_pipeline.next_flight import flight_html_documents, flight_payload


def _page(*payloads: str) -> str:
    scripts = "".join(
        f"<script>self.__next_f.push([1,{json.dumps(p, ensure_ascii=True)}])</script>"
        for p in payloads
    )
    return f"<html><body><div>메뉴</div>{scripts}</body></html>"


def _text_row(row_id: str, text: str) -> str:
    return f"{row_id}:T{len(text.encode('utf-8')):x},{text}"


ARTICLE = "<html><head></head><body><p>GPU 서버 한 대를 여러 사용자가 함께 쓴다면</p><p>둘째 문단</p></body></html>"


def test_finds_article_html_in_text_row() -> None:
    """네이버 D2 처럼 글 HTML 이 텍스트 행(`1a:T…,`)에만 있는 페이지."""
    payload = '0:["$","html"]\n' + _text_row("1a", ARTICLE) + '\n1b:["$","div",null,{}]\n'
    assert flight_html_documents(_page(payload)) == [ARTICLE]


def test_reads_row_split_across_push_calls() -> None:
    """데이터가 여러 push 로 나뉘어 와도 이어 붙여 읽습니다. 길이는 UTF-8 바이트 기준입니다."""
    row = _text_row("2", ARTICLE)
    middle = len(row) // 2
    assert flight_html_documents(_page(row[:middle], row[middle:])) == [ARTICLE]


def test_ignores_text_rows_that_are_not_html() -> None:
    payload = _text_row("3", "그냥 설명 글입니다") + "\n" + _text_row("4", "<div>문단 없음</div>")
    assert flight_html_documents(_page(payload)) == []


def test_page_without_next_data_gives_nothing() -> None:
    assert flight_payload("<html><body><p>본문</p></body></html>") == ""
    assert flight_html_documents("<html><body><p>본문</p></body></html>") == []


def test_longest_document_comes_first() -> None:
    short = "<div><p>짧은 소개</p></div>"
    payload = _text_row("5", short) + "\n" + _text_row("6", ARTICLE)
    assert flight_html_documents(_page(payload)) == [ARTICLE, short]
