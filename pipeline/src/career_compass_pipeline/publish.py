"""검증·게이트를 통과한 Analysis를 ``data/published``에 씁니다.

``analysis_converter.convert_to_analysis``가 만든 :class:`ConversionResult`
하나를 받아, 게시 대상(``result["publish"] is True``)이면 파일을 쓰고
``index.json``을 갱신합니다. 게시 대상이 아니면 **아무 파일도 건드리지
않습니다** — 이미 게시돼 있던 이전 결과가 있어도 그대로 둡니다(부분
덮어쓰기 없음).

기능명세 연결: F-02/F-03 — 웹은 DB·API 없이 빌드 시점에
``data/published``를 정적으로 읽습니다(``apps/web/src/lib/data.ts``).
라우트는 ``index.json``에 선언된 회사×직무 전체를 기준으로 생성되므로,
``data/published``로 처음 전환되는 순간에도 ``index.json``이 비어 있으면
안 됩니다 — :func:`ensure_published_index`가 아직 없을 때
``data/fixtures/index.json``을 그대로 복사해 부트스트랩합니다.

파일 쓰기·index.json 갱신 모두 임시 파일에 쓴 뒤 이름을 바꾸는 방식
(:func:`_atomic_write_json`)으로 처리합니다 — 쓰는 도중 실패해도 기존
파일이 반쯤 쓰인 상태로 남지 않습니다.

LLM 호출 없음, 결정적(deterministic) 파일 I/O.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import TYPE_CHECKING, Any, TypedDict

if TYPE_CHECKING:
    from career_compass_pipeline.analysis_converter import ConversionResult

JsonObject = dict[str, Any]

# 웹이 실제로 읽는 Analysis 최상위 필드 (apps/web/src/types/data.ts).
# 이 목록 밖의 키는 published에 절대 쓰지 않습니다 — 원문 본문·API 키·work
# 중간 산출물이 실수로 섞여 나가는 것을 막는 마지막 방어선입니다.
_ANALYSIS_FIELDS = ("company", "job", "generatedAt", "window", "domains", "suggestions", "evidence")


# ── 출력 타입 ──────────────────────────────────────────────────────────────────


class PublishOutcome(TypedDict):
    """``publish_result`` 반환값."""

    written: bool
    """실제로 파일을 썼는지. False면 게시 대상이 아니라서 아무것도 건드리지 않았습니다."""

    path: str | None
    """쓴 파일 경로. ``written``이 False면 ``None``."""

    reasons: list[str]
    """게시하지 않은 이유 (참조 무결성 오류 + 게이트 제외 사유).
    ``written``이 True면 빈 리스트."""


# ── 파일 I/O 헬퍼 ──────────────────────────────────────────────────────────────


def _load_json(path: Path) -> JsonObject:
    with path.open(encoding="utf-8") as file:
        return json.load(file)


def _atomic_write_json(path: Path, data: JsonObject) -> None:
    """임시 파일에 쓴 뒤 ``os.replace``로 이름을 바꿉니다.

    ``os.replace``는 같은 파일시스템 안에서 원자적이라, 쓰는 도중 프로세스가
    죽어도 대상 파일은 "이전 상태 그대로" 이거나 "새 내용 전체"이지 반쯤
    쓰인 상태가 되지 않습니다.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(path.name + ".tmp")
    tmp_path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    os.replace(tmp_path, path)


def _clean_analysis(analysis: JsonObject) -> JsonObject:
    """웹이 읽는 Analysis 필드만 남깁니다. 순서는 타입 선언과 맞춥니다."""
    return {field: analysis[field] for field in _ANALYSIS_FIELDS}


# ── index.json ────────────────────────────────────────────────────────────────


def ensure_published_index(published_index_path: Path, fixtures_index_path: Path) -> JsonObject:
    """``data/published/index.json`` 이 없으면 fixtures index를 그대로 복사해 만듭니다.

    라우트(``listCombinations``)는 index.json에 선언된 회사×직무 전체를
    기준으로 생성됩니다 — published로 전환되는 첫 실행에도 아직 게시되지
    않은 조합까지 포함한 전체 목록이 있어야, 그 조합들이 "빈 결과"로라도
    라우트를 유지합니다(``apps/web/src/lib/data.ts`` 의 ``emptyAnalysis``
    경로).

    이미 있으면 그대로 읽어 돌려줍니다 — 매번 fixtures로 되돌리지 않습니다.
    """
    if published_index_path.exists():
        return _load_json(published_index_path)
    index = _load_json(fixtures_index_path)
    _atomic_write_json(published_index_path, index)
    return index


def _company_evidence_count(published_root: Path, company_slug: str) -> int:
    """회사 아래 게시된 모든 직무 파일의 evidence id 합집합 크기.

    같은 근거 문서가 여러 직무에 걸칠 수 있어 직무별 evidenceCount를 그냥
    더하면 중복 계산됩니다. 매번 디스크에서 다시 세어, 이 회사의 다른
    직무를 언제 게시했는지와 무관하게 항상 정확한 값을 돌려줍니다.
    """
    company_dir = published_root / company_slug
    if not company_dir.exists():
        return 0

    evidence_ids: set[str] = set()
    for path in sorted(company_dir.glob("*.json")):
        analysis = _load_json(path)
        for item in analysis.get("evidence", []):
            item_id = item.get("id")
            if item_id:
                evidence_ids.add(item_id)
    return len(evidence_ids)


def _update_index_entry(
    index: JsonObject,
    *,
    company_slug: str,
    job_slug: str,
    job_evidence_count: int,
    company_evidence_count: int,
) -> None:
    """게시된 회사·직무 하나만 갱신합니다. 나머지 항목은 그대로 둡니다."""
    for company in index.get("companies", []):
        if company.get("slug") != company_slug:
            continue
        company["status"] = "published"
        company["evidenceCount"] = company_evidence_count
        for job in company.get("jobs", []):
            if job.get("slug") == job_slug:
                job["evidenceCount"] = job_evidence_count
        return


# ── 공개 진입점 ───────────────────────────────────────────────────────────────


def publish_result(
    result: ConversionResult,
    *,
    company_slug: str,
    job_slug: str,
    published_root: Path,
    published_index_path: Path,
    fixtures_index_path: Path,
) -> PublishOutcome:
    """``convert_to_analysis`` 결과 하나를 게시하거나, 게시하지 않은 이유를 돌려줍니다.

    게시 대상이 아니면(``result["publish"]`` 가 False) **아무 파일도
    건드리지 않습니다** — 참조 무결성 검증이나 게이트가 실패했다는 이유로
    이전에 게시돼 있던 유효한 결과를 지우거나 반쯤 덮어쓰지 않습니다.

    Args:
        result: ``convert_to_analysis`` 반환값.
        company_slug: 회사 slug (예: ``"oliveyoung"``).
        job_slug: 직무 slug (예: ``"backend"``).
        published_root: ``data/published`` 경로.
        published_index_path: ``data/published/index.json`` 경로.
        fixtures_index_path: ``data/fixtures/index.json`` 경로
            (published index가 아직 없을 때 부트스트랩용).

    Returns:
        :class:`PublishOutcome`.
    """
    if not result["publish"]:
        reasons = list(result["validation_errors"])
        gate = result["gate"]
        if gate is not None:
            reasons.extend(gate["reasons"])
        return PublishOutcome(written=False, path=None, reasons=reasons)

    analysis = _clean_analysis(result["analysis"])
    analysis_path = published_root / company_slug / f"{job_slug}.json"
    _atomic_write_json(analysis_path, analysis)

    index = ensure_published_index(published_index_path, fixtures_index_path)
    job_evidence_count = len(analysis["evidence"])
    company_evidence_count = _company_evidence_count(published_root, company_slug)
    _update_index_entry(
        index,
        company_slug=company_slug,
        job_slug=job_slug,
        job_evidence_count=job_evidence_count,
        company_evidence_count=company_evidence_count,
    )
    _atomic_write_json(published_index_path, index)

    return PublishOutcome(written=True, path=str(analysis_path), reasons=[])


def unpublish_combo(
    *,
    company_slug: str,
    job_slug: str,
    published_root: Path,
    published_index_path: Path,
) -> bool:
    """게시된 회사×직무 하나를 화면에서 내립니다(갱신에서 근거가 기준 밑으로 준 조합, #341).

    ``index.json`` 선언에서 그 직무를 빼고 게시 파일을 지웁니다. 라우트가 선언에서
    나오므로 그 페이지는 404 가 됩니다 — 9월 재집계(``build_index.py``)가 기준 미달
    조합을 뺀 방식과 같습니다. 회사 근거 수 · ``pairCount`` 는 남은 파일로 다시 세고,
    직무가 하나도 남지 않은 회사는 목록에서 뺍니다. 다른 조합의 값은 건드리지 않습니다.

    Returns:
        선언에 있어서 뺐으면 True, 처음부터 없었으면 False(아무것도 바꾸지 않음).
    """
    index = _load_json(published_index_path)
    companies = index.get("companies", [])
    company = next((c for c in companies if c.get("slug") == company_slug), None)
    if company is None or not any(j.get("slug") == job_slug for j in company.get("jobs", [])):
        return False

    company["jobs"] = [j for j in company["jobs"] if j.get("slug") != job_slug]
    analysis_path = published_root / company_slug / f"{job_slug}.json"
    if analysis_path.exists():
        analysis_path.unlink()
    if company["jobs"]:
        company["evidenceCount"] = _company_evidence_count(published_root, company_slug)
    else:
        index["companies"] = [c for c in companies if c is not company]
        company_dir = published_root / company_slug
        if company_dir.exists() and not any(company_dir.iterdir()):
            company_dir.rmdir()
    if "pairCount" in index:
        index["pairCount"] = sum(len(c.get("jobs", [])) for c in index["companies"])
    _atomic_write_json(published_index_path, index)
    return True
