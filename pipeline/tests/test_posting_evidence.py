from __future__ import annotations

import json
from pathlib import Path

import pytest

from career_compass_pipeline.posting_evidence import (
    EVIDENCE_ID_PREFIX,
    apply_posting_evidence,
    load_area_postings,
    posting_evidence_id,
)

CAREERS_URL = "https://careers.acme.example/jobs"


def _table(*areas: tuple[str, list[dict]], collected_at: str = "2026-09-11") -> dict:
    return {
        "company": "에이크미",
        "company_id": "acme",
        "collected_at": collected_at,
        "areas": [{"area_id": area_id, "postings": postings} for area_id, postings in areas],
    }


def _apply(analysis: dict, table: dict, **kwargs) -> int:
    """채용 페이지 주소만 채워 넣는 래퍼.

    주소는 공고 표가 아니라 ``index.json`` 에서 옵니다(#216). 테스트마다 같은
    값을 다시 적으면 그게 표에 주소를 둔 것과 똑같이 사본이 되므로 여기 한 번만
    적습니다. 주소 자체를 보는 것은 ``test_url_is_the_careers_page_given_by_caller``
    하나입니다.
    """
    return apply_posting_evidence(analysis, table, CAREERS_URL, **kwargs)


def _posting(opening_id: str, title: str = "백엔드 엔지니어", open_date: str | None = None) -> dict:
    return {"opening_id": opening_id, "title": title, "open_date": open_date}


def _analysis(*domains: tuple[str, list[str]]) -> dict:
    return {
        "domains": [
            {"id": f"dom-{area_id}", "label": "결제 정산", "counts": {"blog": 2, "job": 1}, "evidenceIds": list(ids)}
            for area_id, ids in domains
        ],
        "evidence": [
            {"id": "ev-blog1", "title": "글", "publishedAt": "2026-01-01", "source": "blog", "url": "https://b.example/1"}
        ],
    }


# ── id ────────────────────────────────────────────────────────────────────────


def test_evidence_id_is_deterministic_and_prefixed() -> None:
    first = posting_evidence_id("acme", "P-1")
    assert first == posting_evidence_id("acme", "P-1")
    assert first.startswith(EVIDENCE_ID_PREFIX)


def test_evidence_id_splits_by_company_and_opening() -> None:
    assert posting_evidence_id("acme", "P-1") != posting_evidence_id("other", "P-1")
    assert posting_evidence_id("acme", "P-1") != posting_evidence_id("acme", "P-2")


def test_evidence_id_ignores_title_so_renames_do_not_fork() -> None:
    """회사가 공고 제목을 고쳐도 같은 공고면 같은 근거여야 백필이 멱등합니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1", "옛 제목")])))
    before = [e["id"] for e in analysis["evidence"] if e["source"] == "job"]

    _apply(analysis, _table(("acme-01", [_posting("P-1", "새 제목")])))
    after = [e["id"] for e in analysis["evidence"] if e["source"] == "job"]

    assert before == after
    assert [e["title"] for e in analysis["evidence"] if e["source"] == "job"] == ["새 제목"]


# ── 표 읽기 ───────────────────────────────────────────────────────────────────


def test_load_area_postings_finds_by_korean_name_not_filename(tmp_path: Path) -> None:
    """파일명(company_id)과 게시 slug 가 다른 회사가 있어 이름으로 찾습니다."""
    (tmp_path / "gsretail.json").write_text(
        json.dumps(_table(("gs-retail-01", [_posting("1")])) | {"company": "GS리테일", "company_id": "gsretail"}),
        encoding="utf-8",
    )
    found = load_area_postings(tmp_path, "GS리테일")
    assert found is not None
    assert found["company_id"] == "gsretail"


def test_load_area_postings_missing_returns_none(tmp_path: Path) -> None:
    assert load_area_postings(tmp_path, "없는회사") is None


def test_load_area_postings_missing_dir_returns_none(tmp_path: Path) -> None:
    assert load_area_postings(tmp_path / "없는폴더", "에이크미") is None


# ── 근거 만들기 ───────────────────────────────────────────────────────────────


def test_links_to_careers_page_not_a_posting_permalink() -> None:
    """공고는 내려가도 채용 페이지는 안 썩습니다 (#210)."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1"), _posting("P-2")])))

    jobs = [e for e in analysis["evidence"] if e["source"] == "job"]
    assert len(jobs) == 2
    assert {e["url"] for e in jobs} == {CAREERS_URL}


def test_url_is_the_careers_page_given_by_caller() -> None:
    """주소는 인자에서만 옵니다 — 표에 적힌 값을 몰래 보지 않습니다.

    표에 주소를 같이 두었을 때 18곳 중 5곳이 ``index.json`` 과 달랐습니다.
    사본을 지우려고 표에서 뺐으니, 표에 주소가 섞여 들어와도 무시해야 합니다.
    """
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    table = _table(("acme-01", [_posting("P-1")]))
    table["careers_url"] = "https://stale.example/old"

    apply_posting_evidence(analysis, table, "https://index.example/jobs")

    jobs = [e for e in analysis["evidence"] if e["source"] == "job"]
    assert [e["url"] for e in jobs] == ["https://index.example/jobs"]


def test_carries_collected_at_so_screen_can_say_as_of() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1")])))
    assert analysis["evidence"][-1]["collectedAt"] == "2026-09-11"


def test_omits_collected_at_when_unknown() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1")]), collected_at=""))
    assert "collectedAt" not in analysis["evidence"][-1]


@pytest.mark.parametrize(
    "open_date,expected",
    [
        ("2026-09-03T01:00:00.000Z", "2026-09-03"),
        ("2026-08-18 00:00:00", "2026-08-18"),
        ("20260901", ""),  # 구분자가 없어 못 읽습니다 — 틀린 날짜보다 빈 값이 낫습니다.
        (None, ""),
        ("", ""),
        ("2026-9-3", ""),
        (20260901, ""),
    ],
)
def test_published_at_only_accepts_yyyy_mm_dd(open_date, expected) -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1", open_date=open_date)])))
    assert analysis["evidence"][-1]["publishedAt"] == expected


def test_appends_ids_to_domain_keeping_blog_ids_first() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1")])))

    ids = analysis["domains"][0]["evidenceIds"]
    assert ids[0] == "ev-blog1"
    assert ids[1].startswith(EVIDENCE_ID_PREFIX)


def test_does_not_touch_counts_or_blog_evidence() -> None:
    """링크 없는 공고가 있어도 건수는 그대로 둡니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    counts = dict(analysis["domains"][0]["counts"])
    blog = [dict(e) for e in analysis["evidence"]]

    _apply(analysis, _table(("acme-01", [_posting("P-1")])))

    assert analysis["domains"][0]["counts"] == counts
    assert [e for e in analysis["evidence"] if e["source"] == "blog"] == blog


def test_same_posting_in_one_area_twice_yields_one_evidence() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1"), _posting("P-1")])))

    ids = analysis["domains"][0]["evidenceIds"]
    assert len(ids) == len(set(ids))
    assert sum(1 for e in analysis["evidence"] if e["source"] == "job") == 1


def test_same_posting_across_two_areas_is_shared_not_duplicated() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]), ("acme-02", ["ev-blog1"]))
    _apply(
        analysis, _table(("acme-01", [_posting("P-1")]), ("acme-02", [_posting("P-1")]))
    )

    jobs = [e for e in analysis["evidence"] if e["source"] == "job"]
    assert len(jobs) == 1
    assert analysis["domains"][0]["evidenceIds"][1] == jobs[0]["id"]
    assert analysis["domains"][1]["evidenceIds"][1] == jobs[0]["id"]


def test_domain_without_matching_area_is_left_alone() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    changed = _apply(analysis, _table(("other-99", [_posting("P-1")])))
    assert changed == 0
    assert analysis["domains"][0]["evidenceIds"] == ["ev-blog1"]


# ── 멱등 ──────────────────────────────────────────────────────────────────────


def test_second_run_changes_nothing() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    table = _table(("acme-01", [_posting("P-1"), _posting("P-2")]))

    assert _apply(analysis, table) > 0
    snapshot = json.dumps(analysis, sort_keys=True)
    assert _apply(analysis, table) == 0
    assert json.dumps(analysis, sort_keys=True) == snapshot


def test_dropped_posting_is_removed_on_rerun() -> None:
    """표에서 빠진 공고는 근거에서도 빠져야 합니다 — 매번 통째로 다시 만듭니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1"), _posting("P-2")])))
    _apply(analysis, _table(("acme-01", [_posting("P-1")])))

    jobs = [e for e in analysis["evidence"] if e["source"] == "job"]
    assert len(jobs) == 1
    assert analysis["domains"][0]["evidenceIds"] == ["ev-blog1", jobs[0]["id"]]


def test_empty_area_clears_previous_job_evidence() -> None:
    """'표에 없다'(아직 안 뽑음)와 '표에 있는데 비었다'(뽑았는데 없음)는 다릅니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(analysis, _table(("acme-01", [_posting("P-1")])))
    _apply(analysis, _table(("acme-01", [])))

    assert [e for e in analysis["evidence"] if e["source"] == "job"] == []
    assert analysis["domains"][0]["evidenceIds"] == ["ev-blog1"]


# ── counts.job ────────────────────────────────────────────────────────────────


def test_counts_job_is_counted_from_the_table() -> None:
    """칩 숫자와 목록이 같은 표에서 나와야 합니다.

    메가존클라우드 한 영역이 칩 143건 · 목록 14건이었습니다. 매칭 결과는
    회사명 접두사로만 걸린 공고까지 세고 표는 그것을 걸러 낸 뒤라서입니다.
    """
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    analysis["domains"][0]["counts"]["job"] = 143

    _apply(analysis, _table(("acme-01", [_posting("P-1"), _posting("P-2")])))

    assert analysis["domains"][0]["counts"]["job"] == 2


def test_counts_job_drops_to_zero_when_the_table_is_empty() -> None:
    """'표에 있는데 비었다' 는 뽑았는데 없는 것이니 숫자도 0 이어야 합니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    analysis["domains"][0]["counts"]["job"] = 5

    _apply(analysis, _table(("acme-01", [])))

    assert analysis["domains"][0]["counts"]["job"] == 0


def test_counts_job_is_left_alone_when_the_table_has_no_such_area() -> None:
    """표가 모르는 영역의 숫자를 0 으로 덮으면 '아직 안 뽑았다' 가 사라집니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    analysis["domains"][0]["counts"]["job"] = 7

    changed = _apply(analysis, _table(("other-99", [_posting("P-1")])))

    assert changed == 0
    assert analysis["domains"][0]["counts"]["job"] == 7


def test_counts_job_is_left_alone_when_the_label_gate_blocks() -> None:
    """게이트가 지운 ``job`` 키를 이 함수가 0 으로 되살리면 안 됩니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    del analysis["domains"][0]["counts"]["job"]

    _apply(
        analysis,
        _table(("acme-01", [_posting("P-1")])),
        posting_tokens={"acme-01": ["물류"]},  # label 은 "결제 정산"
    )

    assert "job" not in analysis["domains"][0]["counts"]


def test_counts_job_counts_distinct_postings() -> None:
    """같은 공고가 한 영역에 두 번 걸려도 한 건입니다 — 근거 수와 같아야 합니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))

    _apply(analysis, _table(("acme-01", [_posting("P-1"), _posting("P-1")])))

    jobs = [e for e in analysis["evidence"] if e["source"] == "job"]
    assert analysis["domains"][0]["counts"]["job"] == len(jobs) == 1


# ── 칩 이름 게이트 ────────────────────────────────────────────────────────────


def test_label_gate_blocks_titles_when_tokens_do_not_ground_the_label() -> None:
    """건수를 지우는 것과 같은 기준으로 제목도 막습니다."""
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    changed = _apply(
        analysis,
        _table(("acme-01", [_posting("P-1")])),
        posting_tokens={"acme-01": ["물류"]},  # label 은 "결제 정산"
    )
    assert changed == 0
    assert [e for e in analysis["evidence"] if e["source"] == "job"] == []


def test_label_gate_allows_when_a_token_appears_in_the_label() -> None:
    analysis = _analysis(("acme-01", ["ev-blog1"]))
    _apply(
        analysis,
        _table(("acme-01", [_posting("P-1")])),
        posting_tokens={"acme-01": ["정산"]},
    )
    assert len([e for e in analysis["evidence"] if e["source"] == "job"]) == 1
