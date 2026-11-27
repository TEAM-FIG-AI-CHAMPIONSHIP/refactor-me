"""Next.js 페이지 데이터(`self.__next_f`)에 든 본문 HTML 을 꺼냅니다(#357).

Next.js App Router 페이지는 화면을 그릴 데이터를 HTML 안의
``self.__next_f.push([1, "..."])`` 스크립트로 보냅니다. 네이버 D2 의 일부 글은
본문을 화면에 그리지 않고 이 데이터의 텍스트 행에만 둡니다. 그래서 HTML 본문
추출(trafilatura)에도, 브라우저로 그린 화면에도 본문이 없습니다.

텍스트 행은 ``<id>:T<UTF-8 바이트 길이 16진수>,<내용>`` 모양입니다. 예를 들어
``1a:T783d,<html><head></head><body><p>…`` 는 30,781바이트짜리 글 HTML 입니다.
여기서 HTML 로 보이는 행 가운데 가장 긴 것을 본문 후보로 돌려줍니다.

다른 행은 줄바꿈으로 끝나지만 텍스트 행은 길이로 끝나서, 내용 바로 뒤에 다음 행
id 가 줄바꿈 없이 붙습니다(``…</html>d:["$","div",…``). 그래서 행을 앞에서부터
차례로 읽습니다. 텍스트 행이면 길이만큼, 아니면 줄바꿈까지 건너뜁니다(#358 리뷰).
"""

from __future__ import annotations

import json
import re

_PUSH = re.compile(r'self\.__next_f\.push\(\[1,\s*"((?:[^"\\]|\\.)*)"\]\)')
_ROW_ID = re.compile(rb"[0-9a-z]+:")
_TEXT_TAG = re.compile(rb"T([0-9a-f]+),")


def flight_payload(html: str) -> str:
    """HTML 에 든 ``self.__next_f`` 조각을 순서대로 풀어 이어 붙입니다."""
    parts = []
    for raw in _PUSH.findall(html):
        try:
            parts.append(json.loads(f'"{raw}"'))
        except json.JSONDecodeError:
            continue
    return "".join(parts)


def flight_text_rows(html: str) -> list[str]:
    """페이지 데이터의 텍스트 행 내용을 나온 순서대로 돌려줍니다."""
    data = flight_payload(html).encode("utf-8")
    rows = []
    pos = 0
    while pos < len(data):
        row_id = _ROW_ID.match(data, pos)
        if row_id is None:
            # 행 시작이 아니면(행 사이 줄바꿈 등) 다음 줄로 넘어갑니다
            newline = data.find(b"\n", pos)
            pos = len(data) if newline < 0 else newline + 1
            continue
        text_tag = _TEXT_TAG.match(data, row_id.end())
        if text_tag is not None:
            start = text_tag.end()
            end = start + int(text_tag.group(1), 16)
            rows.append(data[start:end].decode("utf-8", errors="ignore"))
            pos = end
            continue
        newline = data.find(b"\n", row_id.end())
        pos = len(data) if newline < 0 else newline + 1
    return rows


def flight_html_documents(html: str) -> list[str]:
    """페이지 데이터의 텍스트 행 가운데 HTML 로 보이는 것을 긴 순서로 돌려줍니다."""
    documents = [
        text for text in flight_text_rows(html) if text.lstrip().startswith("<") and "<p" in text
    ]
    return sorted(documents, key=len, reverse=True)
