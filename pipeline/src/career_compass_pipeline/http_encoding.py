"""``requests`` 응답의 인코딩이 잘못 추측되는 문제를 결정적으로 보정합니다.

``Content-Type`` 헤더에 charset이 없으면 ``requests``는 RFC 2616 기본값인
``ISO-8859-1``로 인코딩을 추측합니다. 한국어 기술 블로그는 실제로 거의
항상 UTF-8이라, 이 추측을 그대로 쓰면 ``response.text``가 한글을
mojibake(``"ìº íì¸ ìì¤í..."``)로 깨뜨립니다. ``trafilatura`` 같은 본문
추출기는 길이 기준만으로 성공 여부를 판단하기 때문에, 깨진 텍스트도
"성공"으로 조용히 저장됩니다.

``fetch_article_content.py`` 수정(#146)에서 처음 발견됐고, 같은
패턴이 ``tech_blog_company_role_census/scripts/extract.py`` 와
``tech_blog_areas/scripts/extract.py`` 에도 있었습니다(#146 리뷰,
DaeunSon) — charset 헤더가 없는 사이트를 다루는 수집·추출 스크립트라면
어디든 재발할 수 있어서 공용 헬퍼로 뽑았습니다.

LLM 호출 없음, 결정적(deterministic) 보정.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable


@runtime_checkable
class _EncodableResponse(Protocol):
    """이 함수가 실제로 쓰는 ``requests.Response`` 의 부분 집합.

    타입 검사·테스트용 최소 인터페이스입니다 — 실제 ``requests.Response``
    뿐 아니라 같은 모양의 가짜 객체로도 테스트할 수 있습니다.
    """

    encoding: str | None
    apparent_encoding: str

    @property
    def headers(self) -> dict: ...


def fix_response_encoding(response: _EncodableResponse) -> None:
    """``Content-Type`` 에 charset이 없으면 ``apparent_encoding`` 으로 보정합니다.

    charset이 이미 명시된 응답은 건드리지 않습니다 — ``requests`` 의 헤더
    기반 추측이 맞을 가능성이 높고, 굳이 바이트 기반 추측(``chardet`` 계열,
    비결정적일 수 있음)으로 덮어쓸 이유가 없습니다.

    ``response.encoding`` 을 제자리에서 바꿉니다(반환값 없음) — 이후
    ``response.text`` 를 읽을 때부터 보정된 인코딩이 적용됩니다.

    Args:
        response: ``requests.Response`` 또는 같은 모양의 객체.
            ``.headers``(``Content-Type`` 조회 가능), ``.encoding``
            (쓰기 가능), ``.apparent_encoding`` 을 가져야 합니다.
    """
    content_type = response.headers.get("Content-Type") or ""
    if "charset" not in content_type.lower():
        response.encoding = response.apparent_encoding
