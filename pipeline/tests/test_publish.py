"""publish_result() 테스트 — #113 회사×직무 Analysis JSON 게시.

검증 축:
 - 게시 대상이면 파일을 쓰고, Analysis 필드만 남긴다(원문·API 키 등 배제)
 - 게시 대상이 아니면 아무 파일도 건드리지 않는다(부분 덮어쓰기 없음) —
   기존에 게시돼 있던 유효한 파일도 그대로 둔다
 - index.json: 없으면 fixtures에서 부트스트랩, 있으면 그대로 재사용
 - index.json: 게시된 회사·직무의 evidenceCount·status만 갱신, 나머지는 보존
 - 회사 evidenceCount는 그 회사의 게시된 모든 직무 evidence id 합집합 —
   직무별 합산이 아니라 중복 제거된 값
 - 재게시(같은 조합을 다시 publish)는 내용을 덮어써 최신 상태를 반영한다
"""

from __future__ import annotations

import json
from pathlib import Path

from career_compass_pipeline.publish import (
    PublishOutcome,
    ensure_published_index,
    publish_result,
    unpublish_combo,
)

ROOT = Path(__file__).resolve().parents[2]

# ── 테스트용 헬퍼 ─────────────────────────────────────────────────────────────


def _analysis(
    *,
    company_slug: str = "acme",
    company_name: str = "에이씨엠이",
    job_slug: str = "backend",
    job_name: str = "서버·백엔드",
    evidence_ids: tuple[str, ...] = ("ev-1", "ev-2"),
) -> dict:
    return {
        "company": {"slug": company_slug, "name": company_name},
        "job": {"slug": job_slug, "name": job_name},
        "generatedAt": "2026-01-01T00:00:00Z",
        "window": {"from": "2025-01-01", "to": "2026-01-01"},
        "domains": [
            {
                "id": "dom-1",
                "label": "영역",
                "counts": {"blog": len(evidence_ids)},
                "evidenceIds": list(evidence_ids),
            }
        ],
        "suggestions": {
            "new": [
                {
                    "id": "sg-1",
                    "title": "제목",
                    "body": "설명",
                    "steps": ["해볼 것"],
                    "domainId": "dom-1",
                    "coversItemIds": [],
                    "evidenceIds": list(evidence_ids),
                }
            ],
            "deepen": [],
        },
        "evidence": [
            {
                "id": eid,
                "title": f"제목 {eid}",
                "publishedAt": "2026-01-01",
                "source": "blog",
                "url": f"https://example.com/{eid}",
            }
            for eid in evidence_ids
        ],
    }


def _conversion_result(
    *,
    analysis: dict | None = None,
    publish: bool = True,
    validation_errors: list[str] | None = None,
    gate_reasons: list[str] | None = None,
) -> dict:
    """analysis_converter.ConversionResult와 같은 모양의 plain dict.

    TypedDict는 런타임에 구조적이라, convert_to_analysis를 실제로 돌리지
    않고도 그 반환값과 같은 모양을 직접 만들 수 있습니다 — 이 모듈은 파일
    I/O만 검증하면 되므로 변환 로직까지 실행할 필요가 없습니다.
    """
    gate = None
    if gate_reasons is not None:
        gate = {"publish": not gate_reasons, "reasons": gate_reasons, "stats": {}}
    return {
        "analysis": analysis if analysis is not None else _analysis(),
        "publish": publish,
        "validation_errors": validation_errors or [],
        "gate": gate,
        "dropped_proposals_quote": [],
        "dropped_evidence_quote": [],
        "empty_new_experience": [],
        "empty_deepen_experience": [],
    }


def _fixtures_index(tmp_path: Path, companies: list[dict] | None = None) -> Path:
    path = tmp_path / "fixtures_index.json"
    index = {
        "generatedAt": "2026-01-01T00:00:00Z",
        "threshold": 4,
        "pairCount": 1,
        "companies": companies
        if companies is not None
        else [
            {
                "slug": "acme",
                "name": "에이씨엠이",
                "status": "collecting",
                "jobs": [
                    {"slug": "backend", "name": "서버·백엔드"},
                    {"slug": "frontend", "name": "웹 프론트엔드"},
                ],
            },
            {
                "slug": "other",
                "name": "다른회사",
                "status": "collecting",
                "jobs": [{"slug": "backend", "name": "서버·백엔드"}],
            },
        ],
    }
    path.write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    return path


def _publish_paths(tmp_path: Path) -> dict[str, Path]:
    return {
        "published_root": tmp_path / "published",
        "published_index_path": tmp_path / "published" / "index.json",
        "fixtures_index_path": _fixtures_index(tmp_path),
    }


# ── 게시 대상이면 파일을 쓴다 ──────────────────────────────────────────────────


def test_publish_writes_analysis_file(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    result = _conversion_result()

    outcome = publish_result(result, company_slug="acme", job_slug="backend", **paths)

    analysis_path = paths["published_root"] / "acme" / "backend.json"
    assert outcome["written"] is True
    assert outcome["path"] == str(analysis_path)
    assert outcome["reasons"] == []
    assert analysis_path.exists()


def test_written_file_contains_only_analysis_fields(tmp_path: Path) -> None:
    """원문 본문·API 키·work 중간 산출물이 published에 섞여 나가면 안 된다."""
    paths = _publish_paths(tmp_path)
    analysis = _analysis()
    result = _conversion_result(analysis=analysis)

    outcome = publish_result(result, company_slug="acme", job_slug="backend", **paths)

    written = json.loads(Path(outcome["path"]).read_text(encoding="utf-8"))
    assert set(written.keys()) == {
        "company",
        "job",
        "generatedAt",
        "window",
        "domains",
        "suggestions",
        "evidence",
    }
    assert written == analysis


def test_real_oliveyoung_analysis_publishes_unchanged(tmp_path: Path) -> None:
    """실제 oliveyoung Analysis(유효한 샘플)도 내용 변형 없이 그대로 게시된다."""
    paths = _publish_paths(tmp_path)
    real_analysis = json.loads(
        (ROOT / "data" / "fixtures" / "oliveyoung" / "backend.json").read_text(encoding="utf-8")
    )
    result = _conversion_result(analysis=real_analysis)

    outcome = publish_result(result, company_slug="oliveyoung", job_slug="backend", **paths)

    assert outcome["written"] is True
    written = json.loads(Path(outcome["path"]).read_text(encoding="utf-8"))
    assert written == real_analysis


def test_written_file_strips_unexpected_extra_fields(tmp_path: Path) -> None:
    """analysis dict에 예상 밖 키가 섞여 있어도 published에는 새 나가지 않는다."""
    paths = _publish_paths(tmp_path)
    analysis = _analysis()
    analysis["_debug_raw_generator_output"] = {"api_key": "sk-leaked", "raw_body": "..."}
    result = _conversion_result(analysis=analysis)

    outcome = publish_result(result, company_slug="acme", job_slug="backend", **paths)

    written = json.loads(Path(outcome["path"]).read_text(encoding="utf-8"))
    assert "_debug_raw_generator_output" not in written


# ── 게시 대상이 아니면 아무 것도 건드리지 않는다 ────────────────────────────────


def test_not_published_writes_nothing(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    result = _conversion_result(publish=False, validation_errors=["suggestions.new has 0 item(s)"])

    outcome = publish_result(result, company_slug="acme", job_slug="backend", **paths)

    assert outcome["written"] is False
    assert outcome["path"] is None
    assert not (paths["published_root"] / "acme").exists()
    assert not paths["published_index_path"].exists()


def test_not_published_reports_validation_errors_as_reasons(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    result = _conversion_result(
        publish=False, validation_errors=["suggestions.new[0] references unknown domain: dom-x"]
    )

    outcome = publish_result(result, company_slug="acme", job_slug="backend", **paths)

    assert "suggestions.new[0] references unknown domain: dom-x" in outcome["reasons"]


def test_not_published_reports_gate_reasons(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    result = _conversion_result(publish=False, gate_reasons=["below_min_blog_evidence"])

    outcome = publish_result(result, company_slug="acme", job_slug="backend", **paths)

    assert "below_min_blog_evidence" in outcome["reasons"]


def test_not_published_does_not_overwrite_previously_published_file(tmp_path: Path) -> None:
    """이전에 게시된 유효한 결과는, 이번 실행이 실패해도 그대로 남아야 한다(부분 덮어쓰기 없음)."""
    paths = _publish_paths(tmp_path)

    ok_result = _conversion_result()
    publish_result(ok_result, company_slug="acme", job_slug="backend", **paths)
    analysis_path = paths["published_root"] / "acme" / "backend.json"
    before = analysis_path.read_text(encoding="utf-8")

    failing_result = _conversion_result(publish=False, validation_errors=["broken"])
    outcome = publish_result(failing_result, company_slug="acme", job_slug="backend", **paths)

    assert outcome["written"] is False
    assert analysis_path.read_text(encoding="utf-8") == before


def test_not_published_leaves_index_untouched(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    publish_result(_conversion_result(), company_slug="acme", job_slug="backend", **paths)
    before = paths["published_index_path"].read_text(encoding="utf-8")

    publish_result(
        _conversion_result(publish=False, validation_errors=["x"]),
        company_slug="acme",
        job_slug="frontend",
        **paths,
    )

    assert paths["published_index_path"].read_text(encoding="utf-8") == before


# ── index.json 부트스트랩·갱신 ─────────────────────────────────────────────────


def test_ensure_published_index_bootstraps_from_fixtures(tmp_path: Path) -> None:
    published_index_path = tmp_path / "published" / "index.json"
    fixtures_index_path = _fixtures_index(tmp_path)
    assert not published_index_path.exists()

    index = ensure_published_index(published_index_path, fixtures_index_path)

    assert published_index_path.exists()
    assert len(index["companies"]) == 2  # fixtures에 선언된 회사 전체를 그대로 복사


def test_ensure_published_index_reuses_existing(tmp_path: Path) -> None:
    """이미 있으면 fixtures로 되돌리지 않고 기존 내용을 그대로 읽는다."""
    published_index_path = tmp_path / "published" / "index.json"
    fixtures_index_path = _fixtures_index(tmp_path)
    published_index_path.parent.mkdir(parents=True)
    published_index_path.write_text(json.dumps({"companies": [], "custom": True}), encoding="utf-8")

    index = ensure_published_index(published_index_path, fixtures_index_path)

    assert index == {"companies": [], "custom": True}


def test_publish_updates_job_evidence_count(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    result = _conversion_result(analysis=_analysis(evidence_ids=("ev-1", "ev-2", "ev-3")))

    publish_result(result, company_slug="acme", job_slug="backend", **paths)

    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    company = next(c for c in index["companies"] if c["slug"] == "acme")
    job = next(j for j in company["jobs"] if j["slug"] == "backend")
    assert job["evidenceCount"] == 3


def test_publish_sets_company_status_published(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    result = _conversion_result()

    publish_result(result, company_slug="acme", job_slug="backend", **paths)

    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    company = next(c for c in index["companies"] if c["slug"] == "acme")
    assert company["status"] == "published"


def test_company_evidence_count_is_union_not_sum_across_jobs(tmp_path: Path) -> None:
    """근거 하나가 여러 직무에 걸치면, 회사 evidenceCount는 직무별 합산이 아니라 합집합이어야 한다."""
    paths = _publish_paths(tmp_path)

    backend = _analysis(job_slug="backend", evidence_ids=("ev-1", "ev-2"))
    frontend = _analysis(job_slug="frontend", evidence_ids=("ev-2", "ev-3"))  # ev-2 중복

    publish_result(_conversion_result(analysis=backend), company_slug="acme", job_slug="backend", **paths)
    publish_result(
        _conversion_result(analysis=frontend), company_slug="acme", job_slug="frontend", **paths
    )

    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    company = next(c for c in index["companies"] if c["slug"] == "acme")
    assert company["evidenceCount"] == 3  # ev-1, ev-2, ev-3 (ev-2를 두 번 세지 않음)


def test_publish_does_not_touch_other_companies_in_index(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    publish_result(_conversion_result(), company_slug="acme", job_slug="backend", **paths)

    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    other = next(c for c in index["companies"] if c["slug"] == "other")
    assert other["status"] == "collecting"
    assert other["jobs"][0].get("evidenceCount") is None


def test_publish_does_not_touch_sibling_job_not_yet_published(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    publish_result(_conversion_result(), company_slug="acme", job_slug="backend", **paths)

    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    company = next(c for c in index["companies"] if c["slug"] == "acme")
    frontend_job = next(j for j in company["jobs"] if j["slug"] == "frontend")
    assert frontend_job.get("evidenceCount") is None


# ── 재게시(같은 조합을 다시 publish) ───────────────────────────────────────────


def test_republishing_overwrites_content_and_counts(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    publish_result(
        _conversion_result(analysis=_analysis(evidence_ids=("ev-1",))),
        company_slug="acme",
        job_slug="backend",
        **paths,
    )
    publish_result(
        _conversion_result(analysis=_analysis(evidence_ids=("ev-1", "ev-2", "ev-3"))),
        company_slug="acme",
        job_slug="backend",
        **paths,
    )

    analysis_path = paths["published_root"] / "acme" / "backend.json"
    written = json.loads(analysis_path.read_text(encoding="utf-8"))
    assert len(written["evidence"]) == 3

    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    company = next(c for c in index["companies"] if c["slug"] == "acme")
    job = next(j for j in company["jobs"] if j["slug"] == "backend")
    assert job["evidenceCount"] == 3
    assert company["evidenceCount"] == 3


# ── 원자적 쓰기 ────────────────────────────────────────────────────────────────


def test_publish_leaves_no_stray_tmp_file(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    publish_result(_conversion_result(), company_slug="acme", job_slug="backend", **paths)

    company_dir = paths["published_root"] / "acme"
    tmp_files = list(company_dir.glob("*.tmp"))
    assert tmp_files == []


def test_publish_outcome_type_fields() -> None:
    """PublishOutcome의 세 키를 모두 가지는지 확인."""
    outcome: PublishOutcome = {"written": False, "path": None, "reasons": []}
    assert set(outcome.keys()) == {"written", "path", "reasons"}


# ── 기준 밑으로 준 조합을 내린다 (#341) ────────────────────────────────────────


def _publish_two_acme_jobs(paths: dict[str, Path]) -> None:
    for job, ids in (("backend", ("ev-1", "ev-2")), ("frontend", ("ev-2", "ev-3"))):
        result = _conversion_result(analysis=_analysis(evidence_ids=ids))
        publish_result(result, company_slug="acme", job_slug=job, **paths)


def _unpublish(paths: dict[str, Path], company: str, job: str) -> bool:
    return unpublish_combo(
        company_slug=company,
        job_slug=job,
        published_root=paths["published_root"],
        published_index_path=paths["published_index_path"],
    )


def test_unpublish_removes_job_and_file_and_recounts(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    _publish_two_acme_jobs(paths)

    assert _unpublish(paths, "acme", "frontend") is True

    assert not (paths["published_root"] / "acme" / "frontend.json").exists()
    assert (paths["published_root"] / "acme" / "backend.json").exists()
    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    acme = next(c for c in index["companies"] if c["slug"] == "acme")
    assert [j["slug"] for j in acme["jobs"]] == ["backend"]
    assert acme["evidenceCount"] == 2
    assert index["pairCount"] == 2  # acme/backend · other/backend


def test_unpublish_last_job_removes_company(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    result = _conversion_result()
    publish_result(result, company_slug="other", job_slug="backend", **paths)

    assert _unpublish(paths, "other", "backend") is True

    index = json.loads(paths["published_index_path"].read_text(encoding="utf-8"))
    assert [c["slug"] for c in index["companies"]] == ["acme"]
    assert not (paths["published_root"] / "other").exists()


def test_unpublish_unknown_combo_changes_nothing(tmp_path: Path) -> None:
    paths = _publish_paths(tmp_path)
    _publish_two_acme_jobs(paths)
    before = paths["published_index_path"].read_text(encoding="utf-8")

    assert _unpublish(paths, "acme", "data-ai") is False
    assert _unpublish(paths, "nobody", "backend") is False

    assert paths["published_index_path"].read_text(encoding="utf-8") == before
