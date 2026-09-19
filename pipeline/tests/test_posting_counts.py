from __future__ import annotations

import json
from pathlib import Path

from career_compass_pipeline.aggregate import build_domains
from career_compass_pipeline.posting_counts import load_posting_counts


def _area(area_id: str) -> dict:
    return {
        "id": area_id,
        "area_name": "영역",
        "evidence": [{"article_id": "a1", "roles": ["backend"]}],
    }


def test_load_posting_counts_maps_area_id_to_count(tmp_path: Path) -> None:
    (tmp_path / "different-file-name.json").write_text(
        json.dumps(
            {"company": "에이크미", "areas": [{"area_id": "acme-01", "posting_count": 3}, {"area_id": "acme-02", "posting_count": 0}]}
        ),
        encoding="utf-8",
    )
    assert load_posting_counts(tmp_path, "에이크미") == {"acme-01": 3, "acme-02": 0}


def test_load_posting_counts_missing_file_returns_none(tmp_path: Path) -> None:
    assert load_posting_counts(tmp_path, "없는회사") is None


def test_build_domains_adds_job_count_only_for_matched_areas() -> None:
    domains = build_domains(
        [_area("acme-01"), _area("acme-02")], "backend", posting_counts={"acme-01": 19}
    )
    assert domains[0]["counts"] == {"blog": 1, "job": 19}
    assert domains[1]["counts"] == {"blog": 1}


def test_build_domains_without_posting_counts_has_no_job_key() -> None:
    domains = build_domains([_area("acme-01")], "backend")
    assert "job" not in domains[0]["counts"]


def test_build_domains_keeps_zero_job_count() -> None:
    domains = build_domains([_area("acme-01")], "backend", posting_counts={"acme-01": 0})
    assert domains[0]["counts"]["job"] == 0


def test_apply_posting_counts_only_touches_job_counts() -> None:
    from career_compass_pipeline.posting_counts import apply_posting_counts

    analysis = {
        "domains": [
            {"id": "dom-acme-01", "counts": {"blog": 2}},
            {"id": "dom-acme-02", "counts": {"blog": 1}},
        ]
    }
    assert apply_posting_counts(analysis, {"acme-01": 5}) == 1
    assert analysis["domains"][0]["counts"] == {"blog": 2, "job": 5}
    assert analysis["domains"][1]["counts"] == {"blog": 1}
    assert apply_posting_counts(analysis, {"acme-01": 5}) == 0
