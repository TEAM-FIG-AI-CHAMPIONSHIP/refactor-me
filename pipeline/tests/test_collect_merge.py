from career_compass_pipeline.collect_merge import merge_records, merge_report


def rec(article_id, company="A", title="t", status="new", validation="pass"):
    return {
        "article_id": article_id,
        "company": company,
        "title": title,
        "status": status,
        "validation": {"status": validation},
    }


def test_adds_only_new_records_missing_from_base():
    base = [rec("1", title="오늘 글")]
    older = [rec("2", title="밀려난 글"), rec("3", title="확인 필요 글", status="needs_review"), rec("1", title="오늘 글")]
    merged, added = merge_records(base, [("old", older)])
    assert [r["article_id"] for r in merged] == ["1", "2"]
    assert [(src, r["article_id"]) for src, r in added] == [("old", "2")]


def test_same_title_in_same_company_counts_as_same_article():
    base = [rec("new-url", title="베지어 다시 짓기 (1)")]
    older = [rec("old-url", title="베지어  다시 짓기 (1) "), rec("other", company="B", title="베지어 다시 짓기 (1)")]
    merged, added = merge_records(base, [("old", older)])
    assert [r["article_id"] for _, r in added] == ["other"]
    assert len(merged) == 2


def test_earlier_older_run_wins_over_later_one():
    base = [rec("1")]
    _merged, added = merge_records(base, [("nov", [rec("2", title="x")]), ("oct", [rec("2", title="x"), rec("3", title="y")])])
    assert [(src, r["article_id"]) for src, r in added] == [("nov", "2"), ("oct", "3")]


def test_report_adds_counts_and_validation_per_company():
    base_report = {
        "run_id": "today",
        "as_of": "2026-12-23",
        "companies": [
            {"company": "A", "counts": {"new": 1}, "validation": {"pass": 1, "fail": 0, "unknown": 0}},
            {"company": "B", "counts": {"new": 0}, "validation": {"pass": 0, "fail": 0, "unknown": 0}},
        ],
    }
    added = [("nov", rec("2", validation="pass")), ("nov", rec("3", validation="needs_review"))]
    report = merge_report(base_report, "merged", {"nov": {"as_of": "2026-11-27"}}, added)
    a, b = report["companies"]
    assert a["counts"]["new"] == 3
    assert a["validation"] == {"pass": 2, "fail": 0, "unknown": 1}
    assert a["merged_added"] == 2
    assert "merged_added" not in b
    assert report["run_id"] == "merged"
    assert report["merged_from"] == [{"run_id": "nov", "as_of": "2026-11-27", "added": 2}]
    assert base_report["companies"][0]["counts"]["new"] == 1
