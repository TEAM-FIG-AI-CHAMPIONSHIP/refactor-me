"""C안(회사×직무) 생성 입력 팩을 조립합니다.

``data/published/index.json`` 의 선언 조합이 정본입니다. 재라벨 뒤
근거를 다시 세어 재생성된 파일이라, 게이트(근거 2편)를 넘을 조합만
들어 있습니다. ``data/fixtures/index.json`` 은 재라벨 이전 목록이라
쓰지 않습니다 — 그쪽을 보면 게시될 수 없는 조합까지 프롬프트를
만들게 됩니다.

Area 원본과 공고 매칭은 **한국어 회사명**으로만 붙입니다.

조인하면 안 되는 것
    ``index.json`` 의 하이픈 슬러그(``gs-retail``, ``line-plus``)와
    ``area_postings_match`` 의 ``company_id``(``gsretail``, ``line``)는
    표기가 다릅니다. 슬러그끼리 맞추면 공고 매칭이 조용히 빠집니다.

Area 원본이 없는 조합
    ``group5_areas.json`` 을 안 읽으면 올리브영·NHN Cloud·kt cloud·
    라인플러스·배민·컬리 23개 조합이 비어 있습니다. 그때는 예외를 내지
    않고 ``no_area_data`` 경고만 남깁니다.

LLM 호출 없음. 결정적 조립만 합니다.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import TypedDict

AREA_GROUP_FILES: tuple[str, ...] = (
    "group1_areas.json",
    "group2_areas.json",
    "group3_areas.json",
    "group4_areas.json",
    "group5_areas.json",
)

WARNING_NO_AREA_DATA = "no_area_data"
WARNING_NO_POSTINGS_MATCH = "no_postings_match"


class InputWarning(TypedDict):
    code: str
    company_slug: str
    company_name: str
    job_slug: str
    job_name: str


class InputPack(TypedDict):
    company_slug: str
    company_name: str
    job_slug: str
    job_name: str
    postings_company_id: str | None
    source_area_file: str | None
    areas: list[dict]
    postings_match: dict | None


class InputPackReport(TypedDict):
    packs: list[InputPack]
    warnings: list[InputWarning]
    stats: dict[str, int]


def _load_json(path: Path) -> object:
    return json.loads(path.read_text(encoding="utf-8"))


def repo_root_from_here() -> Path:
    """이 파일 기준 저장소 루트 (``pipeline/src/career_compass_pipeline/``)."""
    return Path(__file__).resolve().parents[3]


def load_area_companies_by_name(
    research_dir: Path,
    *,
    filenames: tuple[str, ...] = AREA_GROUP_FILES,
) -> dict[str, tuple[dict, str]]:
    """한국어 회사명 → (회사 Area dict, 상대 파일명)."""
    by_name: dict[str, tuple[dict, str]] = {}
    for filename in filenames:
        path = research_dir / filename
        if not path.exists():
            continue
        payload = _load_json(path)
        if not isinstance(payload, list):
            continue
        for company_obj in payload:
            if not isinstance(company_obj, dict):
                continue
            name = company_obj.get("company")
            if not isinstance(name, str) or not name:
                continue
            by_name[name] = (company_obj, filename)
    return by_name


def load_postings_match_by_name(match_index: dict) -> dict[str, dict]:
    """한국어 회사명 → area_postings_match index 행.

    ``company_id`` 나 화면 slug 로 키를 만들지 않습니다.
    """
    by_name: dict[str, dict] = {}
    for row in match_index.get("companies") or []:
        if not isinstance(row, dict):
            continue
        name = row.get("company")
        if not isinstance(name, str) or not name:
            continue
        by_name[name] = row
    return by_name


def evidence_matches_role(evidence: dict, role: str) -> bool:
    """이 근거가 해당 직무 카탈로그에 실리는지.

    ``build_domains`` / ``build_evidence_catalog`` 과 같습니다.
    ``roles`` 가 비어 있으면 어떤 직무에도 안 걸린 것으로 봅니다.
    """
    return role in (evidence.get("roles") or [])


def _areas_for_job(company_obj: dict, job_slug: str) -> list[dict]:
    """해당 직무에 걸린 Area만 남기고, Area 안 evidence 도 직무로 거릅니다.

    Area ``roles`` 가 비어 있으면 Area 자체는 빼지 않습니다 — 그룹5 일부는
    Area roles 가 빈 배열입니다. 다만 개별 evidence 는
    :func:`evidence_matches_role` 로 한 번 더 걸러, 게시 카탈로그에 안
    실릴 글을 프롬프트에 넣지 않습니다. 걸러서 evidence 가 0이면 그 Area
    는 빼입니다.
    """
    selected: list[dict] = []
    for area in company_obj.get("areas") or []:
        if not isinstance(area, dict):
            continue
        # 재분류(role_relabel ④)가 "이 직무로는 안 묶인다"고 판정한 영역.
        # ``roles`` 로는 표현할 수 없다 — 빈 배열이 "게이트 없음"이라
        # 네 직무가 전부 드롭된 영역이 오히려 전부 열리기 때문이다.
        if job_slug in (area.get("dropped_roles") or []):
            continue
        roles = area.get("roles")
        if roles and job_slug not in roles:
            continue
        filtered = [
            ev
            for ev in (area.get("evidence") or [])
            if isinstance(ev, dict) and evidence_matches_role(ev, job_slug)
        ]
        if not filtered:
            continue
        selected.append({**area, "evidence": filtered})
    return selected


def _match_for_areas(match_doc: dict | None, areas: list[dict]) -> dict | None:
    if match_doc is None:
        return None
    by_id = {
        row.get("area_id"): row
        for row in match_doc.get("areas") or []
        if isinstance(row, dict) and row.get("area_id")
    }
    return {
        "company_id": match_doc.get("company_id"),
        "areas": [
            by_id[area_id]
            for area in areas
            if (area_id := area.get("id")) in by_id
        ],
    }


def build_input_packs(
    repo_root: Path,
    *,
    area_filenames: tuple[str, ...] = AREA_GROUP_FILES,
) -> InputPackReport:
    """선언된 회사×직무 조합에 대한 입력 팩과 경고를 만듭니다.

    Area 원본이나 공고 매칭이 없어도 예외를 내지 않습니다.
    """
    index_path = repo_root / "data" / "published" / "index.json"
    research_dir = repo_root / "data" / "research" / "tech_blog_engineering_focus_29"
    match_index_path = repo_root / "data" / "research" / "area_postings_match" / "json" / "index.json"

    index = _load_json(index_path)
    if not isinstance(index, dict):
        raise TypeError("index.json must be an object")

    areas_by_name = load_area_companies_by_name(
        research_dir, filenames=area_filenames
    )
    match_index = _load_json(match_index_path)
    if not isinstance(match_index, dict):
        raise TypeError("area_postings_match index.json must be an object")
    match_by_name = load_postings_match_by_name(match_index)

    packs: list[InputPack] = []
    warnings: list[InputWarning] = []

    for company in index.get("companies") or []:
        if not isinstance(company, dict):
            continue
        company_slug = company.get("slug") or ""
        company_name = company.get("name") or ""
        jobs = company.get("jobs") or []

        area_entry = areas_by_name.get(company_name)
        match_row = match_by_name.get(company_name)

        match_doc: dict | None = None
        if match_row and match_row.get("output_json"):
            match_path = repo_root / match_row["output_json"]
            if match_path.exists():
                loaded = _load_json(match_path)
                if isinstance(loaded, dict):
                    match_doc = loaded

        postings_company_id = None
        if match_row and isinstance(match_row.get("company_id"), str):
            postings_company_id = match_row["company_id"]
        elif match_doc and isinstance(match_doc.get("company_id"), str):
            postings_company_id = match_doc["company_id"]

        for job in jobs:
            if not isinstance(job, dict):
                continue
            job_slug = job.get("slug") or ""
            job_name = job.get("name") or ""

            if area_entry is None:
                warnings.append(
                    {
                        "code": WARNING_NO_AREA_DATA,
                        "company_slug": company_slug,
                        "company_name": company_name,
                        "job_slug": job_slug,
                        "job_name": job_name,
                    }
                )
                continue

            if match_row is None:
                warnings.append(
                    {
                        "code": WARNING_NO_POSTINGS_MATCH,
                        "company_slug": company_slug,
                        "company_name": company_name,
                        "job_slug": job_slug,
                        "job_name": job_name,
                    }
                )

            company_obj, source_file = area_entry
            areas = _areas_for_job(company_obj, job_slug)
            packs.append(
                {
                    "company_slug": company_slug,
                    "company_name": company_name,
                    "job_slug": job_slug,
                    "job_name": job_name,
                    "postings_company_id": postings_company_id,
                    "source_area_file": source_file,
                    "areas": areas,
                    "postings_match": _match_for_areas(match_doc, areas),
                }
            )

    no_area = sum(1 for w in warnings if w["code"] == WARNING_NO_AREA_DATA)
    no_match = sum(1 for w in warnings if w["code"] == WARNING_NO_POSTINGS_MATCH)
    return {
        "packs": packs,
        "warnings": warnings,
        "stats": {
            "packs": len(packs),
            "warnings": len(warnings),
            "no_area_data": no_area,
            "no_postings_match": no_match,
        },
    }


def write_packs(report: InputPackReport, output_dir: Path) -> None:
    """팩을 ``{company_slug}/{job_slug}.json`` 으로 저장하고 매니페스트를 씁니다."""
    output_dir.mkdir(parents=True, exist_ok=True)
    for pack in report["packs"]:
        dest = output_dir / pack["company_slug"] / f"{pack['job_slug']}.json"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(
            json.dumps(pack, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    manifest = {
        "stats": report["stats"],
        "warnings": report["warnings"],
        "packs": [
            {
                "company_slug": pack["company_slug"],
                "company_name": pack["company_name"],
                "job_slug": pack["job_slug"],
                "job_name": pack["job_name"],
                "source_area_file": pack["source_area_file"],
                "area_count": len(pack["areas"]),
                "path": f"{pack['company_slug']}/{pack['job_slug']}.json",
            }
            for pack in report["packs"]
        ],
    }
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
