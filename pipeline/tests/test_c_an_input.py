"""C안 입력 팩 — 한국어 회사명 조인, group5 Area, no_area_data 경고."""

from __future__ import annotations

import json
from pathlib import Path

from career_compass_pipeline.c_an_input import (
    AREA_GROUP_FILES,
    WARNING_NO_AREA_DATA,
    WARNING_NO_POSTINGS_MATCH,
    _areas_for_job,
    build_input_packs,
    evidence_matches_role,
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
GROUP5_PAIR_COUNT = 11
"""재라벨·재집계 뒤 선언에 남은 group5 조합 수 (#140: 팩 기준을 published/index.json 으로 옮김).

첫 갱신(#341)에서 근거가 1편으로 준 우아한형제들 웹 프론트엔드 · 컬리 서버·백엔드를 내려 15 → 13,
④ 가 서버·데이터 글을 붙여 기준을 넘었던 컬리 · CJ올리브영 웹 프론트엔드를 내려 13 → 11 (#413 리뷰)."""

DECLARED_PAIR_COUNT = 71
"""``data/published/index.json`` 의 선언 조합 수. 재생성될 때마다 바뀝니다."""


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False) + "\n", encoding="utf-8")


def _fake_repo(tmp_path: Path) -> Path:
    """슬러그가 하이픈이고 company_id 는 하이픈이 없는 최소 저장소."""
    _write_json(
        tmp_path / "data" / "published" / "index.json",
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
                        "evidence": [
                            {
                                "article_id": "gs-a1",
                                "title": "검색",
                                "roles": ["backend", "data-ai"],
                            }
                        ],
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
                        "evidence": [
                            {
                                "article_id": "oy-a1",
                                "title": "재고",
                                "roles": ["backend"],
                            }
                        ],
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
    assert report["stats"]["packs"] == DECLARED_PAIR_COUNT


def test_real_repo_without_group5_warns_group5_pairs() -> None:
    without_group5 = tuple(name for name in AREA_GROUP_FILES if name != "group5_areas.json")
    report = build_input_packs(REPO_ROOT, area_filenames=without_group5)
    no_area = [w for w in report["warnings"] if w["code"] == WARNING_NO_AREA_DATA]
    assert {w["company_name"] for w in no_area} == GROUP5_COMPANIES
    assert len(no_area) == GROUP5_PAIR_COUNT
    assert report["stats"]["packs"] == DECLARED_PAIR_COUNT - GROUP5_PAIR_COUNT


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


def test_evidence_matches_role_matches_catalog_filter() -> None:
    assert evidence_matches_role({"roles": ["backend", "mobile"]}, "backend")
    assert not evidence_matches_role({"roles": ["backend", "mobile"]}, "frontend")
    assert not evidence_matches_role({"roles": []}, "backend")
    assert not evidence_matches_role({}, "backend")


def test_pack_filters_evidence_by_job_role(tmp_path: Path) -> None:
    """Area 는 네 직무에 걸려도, frontend 가 아닌 글은 팩에서 빠진다."""
    repo = _fake_repo(tmp_path)
    areas_path = (
        repo / "data" / "research" / "tech_blog_engineering_focus_29" / "group1_areas.json"
    )
    _write_json(
        areas_path,
        [
            {
                "company": "GS리테일",
                "areas": [
                    {
                        "id": "gsretail-01",
                        "area_name": "검색",
                        "roles": ["backend", "data-ai", "frontend", "mobile"],
                        "evidence": [
                            {
                                "article_id": "shared",
                                "title": "공통",
                                "roles": ["backend", "frontend"],
                            },
                            {
                                "article_id": "bt-module",
                                "title": "블루투스 모듈",
                                "roles": ["backend", "mobile", "data-ai"],
                            },
                        ],
                    }
                ],
            }
        ],
    )
    index_path = repo / "data" / "published" / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    index["companies"][0]["jobs"].append({"slug": "frontend", "name": "웹 프론트엔드"})
    _write_json(index_path, index)

    report = build_input_packs(repo)
    frontend = next(
        pack
        for pack in report["packs"]
        if pack["company_slug"] == "gs-retail" and pack["job_slug"] == "frontend"
    )
    ids = [ev["article_id"] for ev in frontend["areas"][0]["evidence"]]
    assert ids == ["shared"]
    backend = next(
        pack
        for pack in report["packs"]
        if pack["company_slug"] == "gs-retail" and pack["job_slug"] == "backend"
    )
    backend_ids = [ev["article_id"] for ev in backend["areas"][0]["evidence"]]
    assert "bt-module" in backend_ids
    assert "shared" in backend_ids


def test_real_socar_frontend_excludes_backend_only_evidence() -> None:
    report = build_input_packs(REPO_ROOT)
    pack = next(
        item
        for item in report["packs"]
        if item["company_slug"] == "socar" and item["job_slug"] == "frontend"
    )
    ids = [
        ev.get("article_id")
        for area in pack["areas"]
        for ev in area.get("evidence") or []
    ]
    assert "0a93ce2313cbe4b3" not in ids
    assert "c86984a9b70b3710" not in ids


def test_dropped_roles_excludes_area_even_with_tagged_evidence() -> None:
    """재분류가 드롭한 (영역 × 직무)는 근거가 남아 있어도 빼입니다.

    ``roles`` 만으로는 표현할 수 없습니다 — 빈 배열이 "게이트 없음"이라
    네 직무가 전부 드롭된 영역이 오히려 전부 열립니다.
    """
    company = {
        "company": "테스트",
        "areas": [
            {
                "id": "t-01",
                "area_name": "영역 하나",
                "roles": [],
                "dropped_roles": ["frontend"],
                "evidence": [{"article_id": "a1", "roles": ["frontend", "backend"]}],
            }
        ],
    }

    assert _areas_for_job(company, "frontend") == []
    assert len(_areas_for_job(company, "backend")) == 1
