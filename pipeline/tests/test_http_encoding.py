"""fix_response_encoding() 테스트 — #146 mojibake 보정 헬퍼.

검증 축:
 - charset 없는 Content-Type이면 apparent_encoding으로 덮어씀
 - charset이 이미 명시돼 있으면 건드리지 않음
 - Content-Type 헤더 자체가 없어도 동작함 (charset 없는 것과 동일 취급)
 - 대소문자 무관하게 "charset" 문자열을 인식함
"""

from __future__ import annotations

from career_compass_pipeline.http_encoding import fix_response_encoding


class FakeResponse:
    """requests.Response 흉내 — encoding/headers/apparent_encoding만 있으면 됩니다."""

    def __init__(
        self,
        *,
        content_type: str | None,
        encoding: str | None,
        apparent_encoding: str = "utf-8",
    ) -> None:
        self.headers = {"Content-Type": content_type} if content_type is not None else {}
        self.encoding = encoding
        self.apparent_encoding = apparent_encoding


def test_missing_charset_overwritten_with_apparent_encoding() -> None:
    """#146 실제 재현 사례: oliveyoung.tech처럼 charset 없는 사이트."""
    response = FakeResponse(
        content_type="text/html", encoding="ISO-8859-1", apparent_encoding="utf-8"
    )
    fix_response_encoding(response)
    assert response.encoding == "utf-8"


def test_explicit_charset_left_untouched() -> None:
    response = FakeResponse(
        content_type="text/html; charset=utf-8",
        encoding="utf-8",
        apparent_encoding="ISO-8859-1",  # 일부러 반대로 둬서 안 건드렸는지 확인
    )
    fix_response_encoding(response)
    assert response.encoding == "utf-8"


def test_explicit_non_utf8_charset_left_untouched() -> None:
    """charset이 명시돼 있으면 그게 utf-8이 아니어도 존중한다."""
    response = FakeResponse(
        content_type="text/html; charset=euc-kr",
        encoding="EUC-KR",
        apparent_encoding="utf-8",
    )
    fix_response_encoding(response)
    assert response.encoding == "EUC-KR"


def test_missing_content_type_header_treated_as_no_charset() -> None:
    response = FakeResponse(content_type=None, encoding="ISO-8859-1", apparent_encoding="utf-8")
    fix_response_encoding(response)
    assert response.encoding == "utf-8"


def test_charset_detection_is_case_insensitive() -> None:
    response = FakeResponse(
        content_type="text/html; CHARSET=UTF-8",
        encoding="utf-8",
        apparent_encoding="ISO-8859-1",
    )
    fix_response_encoding(response)
    assert response.encoding == "utf-8"  # 건드리지 않아야 함


def test_empty_content_type_treated_as_no_charset() -> None:
    response = FakeResponse(content_type="", encoding="ISO-8859-1", apparent_encoding="utf-8")
    fix_response_encoding(response)
    assert response.encoding == "utf-8"
