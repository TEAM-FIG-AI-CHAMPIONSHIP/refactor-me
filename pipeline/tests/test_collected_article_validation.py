"""collected_article_validation 테스트 — #243 글 레코드 3상태 검증."""

from __future__ import annotations

from datetime import UTC, datetime

from career_compass_pipeline.collected_article_validation import validate_collected_article

AS_OF = datetime(2026, 10, 9, tzinfo=UTC)


def record(**overrides) -> dict:
    base = {
        "status": "new",
        "extraction": "ok",
        "content": "이번 글에서는 실제 운영 중 겪은 장애 대응 경험을 자세히 설명합니다. " * 5,
        "published_at": "2026-09-01T00:00:00+00:00",
    }
    base.update(overrides)
    return base


def test_clean_record_passes() -> None:
    result = validate_collected_article(record(), as_of=AS_OF)
    assert result == {"status": "pass", "reasons": []}


def test_needs_review_is_unknown_not_fail() -> None:
    result = validate_collected_article(
        record(status="needs_review", published_at=None), as_of=AS_OF
    )
    assert result["status"] == "unknown"
    assert "needs_review" in result["reasons"]


def test_not_article_extraction_is_unknown() -> None:
    result = validate_collected_article(record(extraction="not_article"), as_of=AS_OF)
    assert result["status"] == "unknown"
    assert "not_article" in result["reasons"]


def test_blocked_extraction_is_unknown() -> None:
    result = validate_collected_article(record(extraction="blocked"), as_of=AS_OF)
    assert result["status"] == "unknown"
    assert "blocked" in result["reasons"]


def test_failed_extraction_is_unknown() -> None:
    result = validate_collected_article(record(extraction="failed", content=None), as_of=AS_OF)
    assert result["status"] == "unknown"
    assert "failed" in result["reasons"]


def test_gone_extraction_is_fail_not_unknown() -> None:
    """404·410은 판단 불가가 아니라 썩은 근거라 fail (A 리뷰, PR #243)."""
    result = validate_collected_article(record(extraction="gone", content=None), as_of=AS_OF)
    assert result["status"] == "fail"
    assert result["reasons"] == ["http_404"]


def test_short_extraction_with_summary_like_leftover_is_unknown_not_fail() -> None:
    """A 레코드는 short일 때도 받은 조각을 content에 남긴다. 그 조각이 우연히
    요약체 어미로 끝나도 믿을 수 없는 본문이라 summary_like로 fail시키면
    안 된다 (C·A 리뷰 재현)."""
    result = validate_collected_article(
        record(extraction="short", content="이 글은 쿠버네티스 클러스터 운영 경험을 다룬다."),
        as_of=AS_OF,
    )
    assert result["status"] == "unknown"
    assert result["reasons"] == ["short"]


def test_not_article_with_summary_like_leftover_is_unknown_not_fail() -> None:
    result = validate_collected_article(
        record(extraction="not_article", content="이 글은 쿠버네티스 클러스터 운영 경험을 다룬다."),
        as_of=AS_OF,
    )
    assert result["status"] == "unknown"
    assert result["reasons"] == ["not_article"]


def test_missing_extraction_is_unknown_no_original() -> None:
    """--no-content로 돌리면 extraction 필드가 아예 없다. 걸리는 게 없어서
    pass가 되면 안 된다 (A 리뷰 재현)."""
    result = validate_collected_article(
        {"status": "new", "published_at": "2026-09-01T00:00:00+00:00"}, as_of=AS_OF
    )
    assert result["status"] == "unknown"
    assert result["reasons"] == ["no_original"]


def test_non_korean_content_is_unknown() -> None:
    result = validate_collected_article(
        record(content="This article is written entirely in English about systems."),
        as_of=AS_OF,
    )
    assert result["status"] == "unknown"
    assert "non_korean" in result["reasons"]


def test_summary_like_content_is_fail() -> None:
    result = validate_collected_article(
        record(content="Multi-AZ 설계와 운영 경험을 다룬다. " * 5), as_of=AS_OF
    )
    assert result["status"] == "fail"
    assert "summary_like" in result["reasons"]


def test_older_than_12_months_is_fail() -> None:
    result = validate_collected_article(
        record(published_at="2025-01-01T00:00:00+00:00"), as_of=AS_OF
    )
    assert result["status"] == "fail"
    assert "older_than_12m" in result["reasons"]


def test_exactly_at_boundary_passes() -> None:
    result = validate_collected_article(
        record(published_at="2025-10-10T00:00:00+00:00"), as_of=AS_OF
    )
    assert result["status"] == "pass"


def test_missing_published_at_does_not_trigger_freshness_check() -> None:
    result = validate_collected_article(record(published_at=None), as_of=AS_OF)
    assert "older_than_12m" not in result["reasons"]


def test_mixed_unknown_and_fail_reasons_is_fail() -> None:
    """unknown 사유와 fail 사유가 같이 걸리면 fail — 판단 불가가 아니라
    실제 문제(신선도 등)가 하나라도 확인되면 fail로 본다."""
    result = validate_collected_article(
        record(
            extraction="not_article",
            published_at="2025-01-01T00:00:00+00:00",
        ),
        as_of=AS_OF,
    )
    assert result["status"] == "fail"
    assert set(result["reasons"]) == {"not_article", "older_than_12m"}


def test_no_content_skips_korean_and_summary_checks() -> None:
    result = validate_collected_article(
        record(extraction="failed", content=None), as_of=AS_OF
    )
    assert "non_korean" not in result["reasons"]
    assert "summary_like" not in result["reasons"]
