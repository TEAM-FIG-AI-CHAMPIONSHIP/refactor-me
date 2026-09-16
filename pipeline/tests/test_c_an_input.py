"""C안 입력 팩 — 한국어 회사명 조인, group5 Area, no_area_data 경고."""

from __future__ import annotations

import json
from pathlib import Path

from career_compass_pipeline.c_an_input import (
    AREA_GROUP_FILES,
    WARNING_NO_AREA_DATA,
    WARNING_NO_POSTINGS_MATCH,
    build_input_packs,
    load_area_companies_by_name,
    load_postings_match_by_name,
    write_packs,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
GROUP5_COMPANIES = {
    "CJ올리브영",
    "NHN Cloud",
    "kt cloud",
    "라인플러스",
    "우아한형제들 / 배달의민족",
    "컬리",
}
GROUP5_PAIR_COUNT = 23


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False) + "\n", encoding="utf-8")


def _fake_repo(tmp_path: Path) -> Path:
    """슬러그가 하이픈이고 company_id 는 하이픈이 없는 최소 저장소."""
    _write_json(
        tmp_path / "data" / "fixtures" / "index.json",
        {
            "pairCount": 3,
            "companies": [
                {
                    "slug": "gs-retail",
                    "name": "GS리테일",
                    "jobs": [
                        {"slug": "backend", "name": "서버·백엔드"},
                        {"slug": "data-ai", "name": "데이터·AI"},
                    ],
                },
                {
                    "slug": "oliveyoung",
                    "name": "CJ올리브영",
                    "jobs": [{"slug": "backend", "name": "서버·백엔드"}],
                },
            ],
        },
    )
    _write_json(
        tmp_path / "data" / "research" / "tech_blog_engineering_focus_29" / "group1_areas.json",
        [
            {
                "company": "GS리테일",
                "areas": [
                    {
                        "id": "gsretail-01",
                        "area_name": "검색",
                        "roles": ["backend", "data-ai"],
                    }
                ],
            }
        ],
    )
    _write_json(
        tmp_path / "data" / "research" / "tech_blog_engineering_focus_29" / "group5_areas.json",
        [
            {
                "company": "CJ올리브영",
                "areas": [
                    {
                        "id": "oliveyoung-02",
                        "area_name": "백엔드",
                        "roles": ["backend"],
                    }
                ],
            }
        ],
    )
    _write_json(
        tmp_path / "data" / "research" / "area_postings_match" / "json" / "index.json",
        {
            "companies": [
                {
                    "company": "GS리테일",
                    "company_id": "gsretail",
                    "output_json": "data/research/area_postings_match/json/gsretail.json",
                },
                {
                    "company": "CJ올리브영",
                    "company_id": "oliveyoung",
                    "output_json": "data/research/area_postings_match/json/oliveyoung.json",
                },
            ]
        },
    )
    _write_json(
        tmp_path / "data" / "research" / "area_postings_match" / "json" / "gsretail.json",
        {
            "company": "GS리테일",
            "company_id": "gsretail",
            "areas": [{"area_id": "gsretail-01", "posting_count": 1}],
        },
    )
    _write_json(
        tmp_path / "data" / "research" / "area_postings_match" / "json" / "oliveyoung.json",
        {
            "company": "CJ올리브영",
            "company_id": "oliveyoung",
            "areas": [{"area_id": "oliveyoung-02", "posting_count": 0}],
        },
    )
    return tmp_path


def test_join_uses_korean_name_not_hyphen_slug(tmp_path: Path) -> None:
    """index slug ``gs-retail`` 과 match company_id ``gsretail`` 은 다르다."""
    repo = _fake_repo(tmp_path)
    report = build_input_packs(repo)
    gs = next(
        pack
        for pack in report["packs"]
        if pack["company_slug"] == "gs-retail" and pack["job_slug"] == "backend"
    )
    assert gs["company_name"] == "GS리테일"
    assert gs["postings_company_id"] == "gsretail"
    assert gs["company_slug"] != gs["postings_company_id"]
    assert gs["areas"][0]["id"] == "gsretail-01"
    assert gs["postings_match"] is not None
    assert gs["postings_match"]["areas"][0]["posting_count"] == 1


def test_slug_key_does_not_resolve_postings_match() -> None:
    by_name = load_postings_match_by_name(
        {
            "companies": [
                {"company": "GS리테일", "company_id": "gsretail"},
            ]
        }
    )
    assert "gs-retail" not in by_name
    assert "gsretail" not in by_name
    assert by_name["GS리테일"]["company_id"] == "gsretail"


def test_missing_group5_reports_no_area_data_without_raising(tmp_path: Path) -> None:
    repo = _fake_repo(tmp_path)
    report = build_input_packs(repo, area_filenames=("group1_areas.json",))
    no_area = [w for w in report["warnings"] if w["code"] == WARNING_NO_AREA_DATA]
    assert no_area == [
        {
            "code": WARNING_NO_AREA_DATA,
            "company_slug": "oliveyoung",
            "company_name": "CJ올리브영",
            "job_slug": "backend",
            "job_name": "서버·백엔드",
        }
    ]
    assert all(pack["company_name"] == "GS리테일" for pack in report["packs"])
    assert report["stats"]["no_area_data"] == 1


def test_group5_loaded_includes_oliveyoung(tmp_path: Path) -> None:
    repo = _fake_repo(tmp_path)
    report = build_input_packs(repo)
    slugs = {(pack["company_slug"], pack["job_slug"]) for pack in report["packs"]}
    assert ("oliveyoung", "backend") in slugs
    assert report["stats"]["no_area_data"] == 0


def test_no_postings_match_is_warning_not_error(tmp_path: Path) -> None:
    repo = _fake_repo(tmp_path)
    index_path = repo / "data" / "research" / "area_postings_match" / "json" / "index.json"
    _write_json(index_path, {"companies": []})
    report = build_input_packs(repo)
    codes = {w["code"] for w in report["warnings"]}
    assert WARNING_NO_POSTINGS_MATCH in codes
    assert WARNING_NO_AREA_DATA not in codes
    assert report["packs"]  # Area 는 있으므로 팩은 만든다


def test_write_packs_layout(tmp_path: Path) -> None:
    repo = _fake_repo(tmp_path)
    report = build_input_packs(repo)
    out = tmp_path / "packs"
    write_packs(report, out)
    assert (out / "gs-retail" / "backend.json").exists()
    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["stats"]["packs"] == 3


def test_load_area_companies_skips_missing_files(tmp_path: Path) -> None:
    research = tmp_path / "research"
    research.mkdir()
    by_name = load_area_companies_by_name(
        research, filenames=("group5_areas.json",)
    )
    assert by_name == {}


def test_real_repo_group5_covers_six_companies() -> None:
    report = build_input_packs(REPO_ROOT)
    no_area = [w for w in report["warnings"] if w["code"] == WARNING_NO_AREA_DATA]
    assert no_area == []
    names = {pack["company_name"] for pack in report["packs"]}
    assert GROUP5_COMPANIES <= names
    group5_packs = [
        pack for pack in report["packs"] if pack["company_name"] in GROUP5_COMPANIES
    ]
    assert len(group5_packs) == GROUP5_PAIR_COUNT
    assert all(pack["source_area_file"] == "group5_areas.json" for pack in group5_packs)
    assert report["stats"]["packs"] == 112


def test_real_repo_without_group5_warns_23_pairs() -> None:
    without_group5 = tuple(name for name in AREA_GROUP_FILES if name != "group5_areas.json")
    report = build_input_packs(REPO_ROOT, area_filenames=without_group5)
    no_area = [w for w in report["warnings"] if w["code"] == WARNING_NO_AREA_DATA]
    assert {w["company_name"] for w in no_area} == GROUP5_COMPANIES
    assert len(no_area) == GROUP5_PAIR_COUNT
    assert report["stats"]["packs"] == 112 - GROUP5_PAIR_COUNT


def test_real_repo_hyphen_slugs_keep_match_company_id() -> None:
    report = build_input_packs(REPO_ROOT)
    gs = next(
        pack
        for pack in report["packs"]
        if pack["company_slug"] == "gs-retail" and pack["job_slug"] == "backend"
    )
    assert gs["postings_company_id"] == "gsretail"
    line = next(
        pack
        for pack in report["packs"]
        if pack["company_slug"] == "line-plus" and pack["job_slug"] == "backend"
    )
    assert line["postings_company_id"] == "line"
    assert line["source_area_file"] == "group5_areas.json"
