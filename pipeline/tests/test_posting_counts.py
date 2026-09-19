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


def _domain_analysis(label: str, job: int | None) -> dict:
    counts = {"blog": 1} if job is None else {"blog": 1, "job": job}
    return {"domains": [{"id": "dom-acme-01", "label": label, "counts": counts}]}


def test_label_grounds_count_needs_one_token_in_label() -> None:
    from career_compass_pipeline.posting_counts import label_grounds_count

    assert label_grounds_count("Hive 분석 플랫폼", ["Hive", "게임"])
    assert not label_grounds_count("웹 상점 결제", ["Hive", "게임"])
    assert label_grounds_count("아무 이름", None)


def test_apply_posting_counts_removes_job_when_label_has_no_token() -> None:
    from career_compass_pipeline.posting_counts import apply_posting_counts

    analysis = _domain_analysis("웹 상점 결제", 37)
    changed = apply_posting_counts(analysis, {"acme-01": 37}, {"acme-01": ["Hive", "게임"]})
    assert changed == 1
    assert "job" not in analysis["domains"][0]["counts"]
    # 멱등 — 다시 돌려도 바뀌지 않는다.
    assert apply_posting_counts(analysis, {"acme-01": 37}, {"acme-01": ["Hive", "게임"]}) == 0


def test_apply_posting_counts_keeps_grounded_label_and_zero_counts() -> None:
    from career_compass_pipeline.posting_counts import apply_posting_counts

    grounded = _domain_analysis("Hive 분석", None)
    assert apply_posting_counts(grounded, {"acme-01": 5}, {"acme-01": ["Hive"]}) == 1
    assert grounded["domains"][0]["counts"]["job"] == 5

    zero = _domain_analysis("무관한 이름", None)
    assert apply_posting_counts(zero, {"acme-01": 0}, {"acme-01": ["Hive"]}) == 1
    assert zero["domains"][0]["counts"]["job"] == 0


def test_build_domains_skips_job_when_label_has_no_token() -> None:
    area = _area("acme-01") | {"labels_by_role": {"backend": "웹 상점 결제"}}
    kept = build_domains([area], "backend", posting_counts={"acme-01": 7}, posting_tokens={"acme-01": ["웹"]})
    assert kept[0]["counts"]["job"] == 7
    dropped = build_domains([area], "backend", posting_counts={"acme-01": 7}, posting_tokens={"acme-01": ["Hive"]})
    assert "job" not in dropped[0]["counts"]
