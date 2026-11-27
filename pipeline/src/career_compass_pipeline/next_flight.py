"""Next.js 페이지 데이터(`self.__next_f`)에 든 본문 HTML 을 꺼냅니다(#357).

Next.js App Router 페이지는 화면을 그릴 데이터를 HTML 안의
``self.__next_f.push([1, "..."])`` 스크립트로 보냅니다. 네이버 D2 의 일부 글은
본문을 화면에 그리지 않고 이 데이터의 텍스트 행에만 둡니다. 그래서 HTML 본문
추출(trafilatura)에도, 브라우저로 그린 화면에도 본문이 없습니다.

텍스트 행은 ``<id>:T<UTF-8 바이트 길이 16진수>,<내용>`` 모양입니다. 예를 들어
``1a:T783d,<html><head></head><body><p>…`` 는 30,781바이트짜리 글 HTML 입니다.
여기서 HTML 로 보이는 행 가운데 가장 긴 것을 본문 후보로 돌려줍니다.
"""

from __future__ import annotations

import json
import re

_PUSH = re.compile(r'self\.__next_f\.push\(\[1,\s*"((?:[^"\\]|\\.)*)"\]\)')
_TEXT_ROW = re.compile(rb"(?:^|\n)[0-9a-z]+:T([0-9a-f]+),")


def flight_payload(html: str) -> str:
    """HTML 에 든 ``self.__next_f`` 조각을 순서대로 풀어 이어 붙입니다."""
    parts = []
    for raw in _PUSH.findall(html):
        try:
            parts.append(json.loads(f'"{raw}"'))
        except json.JSONDecodeError:
            continue
    return "".join(parts)


def flight_html_documents(html: str) -> list[str]:
    """페이지 데이터의 텍스트 행 가운데 HTML 로 보이는 것을 긴 순서로 돌려줍니다."""
    data = flight_payload(html).encode("utf-8")
    documents = []
    for match in _TEXT_ROW.finditer(data):
        length = int(match.group(1), 16)
        text = data[match.end() : match.end() + length].decode("utf-8", errors="ignore")
        if text.lstrip().startswith("<") and "<p" in text:
            documents.append(text)
    return sorted(documents, key=len, reverse=True)
