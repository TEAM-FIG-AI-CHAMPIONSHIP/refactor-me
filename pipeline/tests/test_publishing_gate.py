"""publishing_gate 단위 테스트.

검증 축:
 - check_gate: 신규 제안 수 / 블로그 근거 수 기준 판단
 - check_gate: 복합 제외 (두 기준 동시 탈락)
 - check_gate: 경계값 (정확히 임계값일 때)
 - run_gate: 여러 Analysis 일괄 처리, 제외 사유 레코드
 - run_gate: 통계 정확성
"""

from __future__ import annotations

from career_compass_pipeline.publishing_gate import (
    DEFAULT_MIN_BLOG_EVIDENCE,
    DEFAULT_MIN_NEW_SUGGESTIONS,
    check_gate,
    run_gate,
)

# ── 픽스처 헬퍼 ───────────────────────────────────────────────────────────────


def _analysis(
    *,
    new_count: int = 2,
    deepen_count: int = 3,
    blog_count: int = 5,
    job_count: int = 0,
    company_slug: str = "testco",
    job_slug: str = "backend",
) -> dict:
    """테스트용 Analysis dict를 만듭니다."""
    new = [{"id": f"n{i}"} for i in range(new_count)]
    deepen = [{"id": f"d{i}"} for i in range(deepen_count)]
    evidence = (
        [{"id": f"ev-blog-{i}", "source": "blog"} for i in range(blog_count)]
        + [{"id": f"ev-job-{i}", "source": "job"} for i in range(job_count)]
    )
    return {
        "company": {"slug": company_slug, "name": company_slug},
        "job": {"slug": job_slug, "name": job_slug},
        "suggestions": {"new": new, "deepen": deepen},
        "evidence": evidence,
    }


# ── check_gate: 기본 통과 ────────────────────────────────────────────────────


def test_check_gate_passes_with_sufficient_data() -> None:
    analysis = _analysis(new_count=2, blog_count=5)
    result = check_gate(analysis)
    assert result["publish"] is True
    assert result["reasons"] == []


def test_check_gate_stats_accurate() -> None:
    analysis = _analysis(new_count=3, blog_count=7)
    result = check_gate(analysis)
    assert result["stats"]["new_suggestions"] == 3
    assert result["stats"]["blog_evidence_count"] == 7


# ── check_gate: 신규 제안 기준 ───────────────────────────────────────────────


def test_no_new_suggestions_excluded() -> None:
    """신규 제안이 0개면 제외됩니다."""
    analysis = _analysis(new_count=0, blog_count=10)
    result = check_gate(analysis)
    assert result["publish"] is False
    assert "no_new_suggestions" in result["reasons"]


def test_exactly_min_new_suggestions_passes() -> None:
    """신규 제안이 정확히 임계값(기본 1개)이면 통과합니다."""
    analysis = _analysis(new_count=DEFAULT_MIN_NEW_SUGGESTIONS, blog_count=10)
    result = check_gate(analysis)
    assert result["publish"] is True


def test_custom_min_new_suggestions() -> None:
    analysis = _analysis(new_count=1, blog_count=10)
    result = check_gate(analysis, min_new_suggestions=2)
    assert result["publish"] is False
    assert "no_new_suggestions" in result["reasons"]


# ── check_gate: 블로그 근거 기준 ─────────────────────────────────────────────


def test_below_min_blog_evidence_excluded() -> None:
    """블로그 근거가 기본 임계값 미만이면 제외됩니다."""
    analysis = _analysis(new_count=3, blog_count=DEFAULT_MIN_BLOG_EVIDENCE - 1)
    result = check_gate(analysis)
    assert result["publish"] is False
    assert "below_min_blog_evidence" in result["reasons"]


def test_exactly_min_blog_evidence_passes() -> None:
    """블로그 근거가 정확히 임계값이면 통과합니다."""
    analysis = _analysis(new_count=2, blog_count=DEFAULT_MIN_BLOG_EVIDENCE)
    result = check_gate(analysis)
    assert result["publish"] is True


def test_job_evidence_not_counted_as_blog() -> None:
    """채용공고(source='job') 근거는 블로그 편수에 포함되지 않습니다."""
    analysis = _analysis(new_count=2, blog_count=DEFAULT_MIN_BLOG_EVIDENCE - 1, job_count=10)
    result = check_gate(analysis)
    assert result["publish"] is False
    assert result["stats"]["blog_evidence_count"] == DEFAULT_MIN_BLOG_EVIDENCE - 1


def test_custom_min_blog_evidence() -> None:
    analysis = _analysis(new_count=2, blog_count=8)
    result = check_gate(analysis, min_blog_evidence=10)
    assert result["publish"] is False
    assert "below_min_blog_evidence" in result["reasons"]


# ── check_gate: 복합 제외 ────────────────────────────────────────────────────


def test_both_criteria_fail_both_reasons_reported() -> None:
    """두 기준이 동시에 탈락하면 사유가 둘 다 반환됩니다."""
    analysis = _analysis(new_count=0, blog_count=1)
    result = check_gate(analysis)
    assert result["publish"] is False
    assert "no_new_suggestions" in result["reasons"]
    assert "below_min_blog_evidence" in result["reasons"]
    assert len(result["reasons"]) == 2


# ── check_gate: 엣지 케이스 ──────────────────────────────────────────────────


def test_empty_analysis_excluded() -> None:
    """빈 Analysis는 두 기준 모두 탈락합니다."""
    result = check_gate({})
    assert result["publish"] is False
    assert len(result["reasons"]) == 2


def test_missing_suggestions_key_treated_as_zero() -> None:
    analysis = {"evidence": [{"source": "blog"} for _ in range(10)]}
    result = check_gate(analysis)
    assert result["stats"]["new_suggestions"] == 0
    assert "no_new_suggestions" in result["reasons"]


def test_missing_evidence_key_treated_as_zero() -> None:
    analysis = {"suggestions": {"new": [{"id": "n1"}], "deepen": []}}
    result = check_gate(analysis)
    assert result["stats"]["blog_evidence_count"] == 0
    assert "below_min_blog_evidence" in result["reasons"]


# ── run_gate: 일괄 처리 ───────────────────────────────────────────────────────


def test_run_gate_all_pass() -> None:
    analyses = [_analysis(company_slug=f"co{i}") for i in range(3)]
    summary = run_gate(analyses)
    assert len(summary["included"]) == 3
    assert len(summary["excluded"]) == 0
    assert summary["stats"]["included"] == 3


def test_run_gate_all_excluded() -> None:
    analyses = [_analysis(new_count=0, blog_count=0, company_slug=f"co{i}") for i in range(3)]
    summary = run_gate(analyses)
    assert len(summary["included"]) == 0
    assert len(summary["excluded"]) == 3


def test_run_gate_mixed() -> None:
    analyses = [
        _analysis(new_count=2, blog_count=5, company_slug="pass-co"),
        _analysis(new_count=0, blog_count=10, company_slug="fail-co"),
    ]
    summary = run_gate(analyses)
    assert summary["stats"]["total"] == 2
    assert summary["stats"]["included"] == 1
    assert summary["stats"]["excluded"] == 1


def test_run_gate_exclusion_reason_record() -> None:
    """제외된 항목의 사유 레코드에 company/job/reasons/stats가 포함됩니다."""
    analyses = [_analysis(new_count=0, blog_count=1, company_slug="myco", job_slug="frontend")]
    summary = run_gate(analyses)
    assert len(summary["exclusion_reasons"]) == 1
    record = summary["exclusion_reasons"][0]
    assert record["company"] == "myco"
    assert record["job"] == "frontend"
    assert "no_new_suggestions" in record["reasons"]
    assert "below_min_blog_evidence" in record["reasons"]
    assert "new_suggestions" in record["stats"]
    assert "blog_evidence_count" in record["stats"]


def test_run_gate_empty_input() -> None:
    summary = run_gate([])
    assert summary["stats"] == {"total": 0, "included": 0, "excluded": 0}
    assert summary["included"] == []
    assert summary["excluded"] == []
    assert summary["exclusion_reasons"] == []


def test_run_gate_result_type_fields() -> None:
    """반환값이 GateSummary의 모든 키를 가집니다."""
    summary = run_gate([])
    assert set(summary.keys()) == {"included", "excluded", "exclusion_reasons", "stats"}
