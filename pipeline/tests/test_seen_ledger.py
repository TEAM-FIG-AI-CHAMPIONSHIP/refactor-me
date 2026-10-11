"""seen_ledger 테스트 — 증분 수집의 본 글 장부 (#274 ⑧).

검증 축:
 - is_settled / needs_retry: 결론 난 글 · 다시 시도할 글 · 날짜 모르는 글을 가른다
 - merge_run: 걸러질 글도 본문을 받았으면 장부에 적는다 · 기준선을 처음에만 심는다
 - merge_run: 다시 시도할 글은 retry 에, 다음에 받으면 retry 에서 빠진다
 - merge_run: 마지막 수집 시각은 뒤로 가지 않는다
 - default_since: 장부가 없으면 기본값, 있으면 마지막 수집일 - 7일
"""

from __future__ import annotations

from career_compass_pipeline.seen_ledger import (
    BASELINE_RUN,
    default_since,
    empty_ledger,
    is_settled,
    merge_run,
    needs_retry,
    retry_ids,
    seen_ids,
)


def _record(aid: str, *, status: str = "new", extraction: str | None = "ok") -> dict:
    return {
        "article_id": aid,
        "company": "kt cloud",
        "status": status,
        "extraction": extraction,
        "published_at": "2026-10-01T00:00:00+00:00",
    }


def test_settled_and_retry_split():
    assert is_settled(_record("a"))
    assert is_settled(_record("a", extraction="gone"))
    assert is_settled(_record("a", extraction="not_article"))
    assert needs_retry(_record("a", extraction="blocked"))
    assert needs_retry(_record("a", extraction="short"))
    assert needs_retry(_record("a", extraction="failed"))
    unknown_date = _record("a", status="needs_review", extraction=None)
    assert not is_settled(unknown_date)
    assert not needs_retry(unknown_date)


def test_merge_records_all_settled_articles_regardless_of_later_filtering():
    # 웨비나 홍보 글도 본문을 받았으면(ok) 장부에 들어간다 — ③ 에서 걸러지는 것과 상관없다
    ledger = empty_ledger()
    counts = merge_run(
        ledger,
        [_record("eng"), _record("webinar"), _record("nodate", status="needs_review", extraction=None)],
        run_id="final-1010",
        as_of="2026-10-10T14:17:40+00:00",
    )
    assert seen_ids(ledger) == {"eng", "webinar"}
    assert counts["settled"] == 2
    assert counts["skipped"] == 1


def test_merge_seeds_baseline_once():
    ledger = empty_ledger()
    first = merge_run(ledger, [], run_id="r1", as_of="2026-10-10T00:00:00+00:00", baseline_ids=["b1", "b2"])
    second = merge_run(ledger, [], run_id="r2", as_of="2026-10-17T00:00:00+00:00", baseline_ids=["b1", "b2"])
    assert first["baseline"] == 2
    assert second["baseline"] == 0
    assert ledger["articles"]["b1"] == {"run_id": BASELINE_RUN}


def test_retry_then_settled_leaves_retry():
    ledger = empty_ledger()
    merge_run(ledger, [_record("x", extraction="blocked")], run_id="r1", as_of="2026-10-10T00:00:00+00:00")
    assert retry_ids(ledger) == {"x"}
    assert "x" not in seen_ids(ledger)

    merge_run(ledger, [_record("x")], run_id="r2", as_of="2026-10-17T00:00:00+00:00")
    assert retry_ids(ledger) == set()
    assert "x" in seen_ids(ledger)


def test_last_run_never_moves_backward():
    ledger = empty_ledger()
    merge_run(ledger, [], run_id="later", as_of="2026-10-17T00:00:00+00:00")
    merge_run(ledger, [], run_id="earlier", as_of="2026-10-10T00:00:00+00:00")
    assert ledger["last_run"]["run_id"] == "later"


def test_default_since():
    assert default_since(empty_ledger(), "2026-09-12") == ("2026-09-12", "default")
    ledger = empty_ledger()
    merge_run(ledger, [], run_id="final-1010", as_of="2026-10-10T14:17:40+00:00")
    assert default_since(ledger, "2026-09-12") == ("2026-10-03", "seen_ledger")
