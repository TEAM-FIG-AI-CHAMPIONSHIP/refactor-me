"""#240 숫자 비교표를 만든다 (#248 C — 리허설 · 최종 실행 뒤 숫자 확정).

  python pipeline/experiments/number_table/build_number_table.py                 # 가장 최근 실행
  python pipeline/experiments/number_table/build_number_table.py --run 20261011-1000

표 셋을 나눠 낸다 — 성격이 다른 숫자를 한 표에 섞지 않는다(#248 집계 규칙).

  1. 제출 숫자 vs 현재 게시본 — data/published 를 다시 센다
  2. 게시본 근거 740건 — B 의 검증 결과(요약 ↔ 원문 · 404 · 12개월)
  3. 새 글 — A 의 증분 수집 실행 요약과, 레코드마다 붙은 B 의 검증

집계 규칙
  - 상태별(pass · fail · unknown) 표가 기준이다. 글 하나에 상태가 하나라 합계가 전체와 맞는다
  - 이유별 표는 한 글에 이유가 여러 개 붙을 수 있어 합계가 전체보다 클 수 있다
  - unknown 은 분모(전체)에는 넣고, 통과 비율은 pass / (pass + fail) 로 따로 낸다
  - 새 글 표에는 non_korean 칸을 따로 둔다

숫자 확정을 위해 서로 다른 출처가 맞는지도 대조한다(어긋나면 표 아래 "대조" 에 적는다).
  - A 의 수집 건수(새 글 + 확인 필요) = B 의 검증 건수(pass + fail + unknown)
  - B 의 단계 리포트(stage_report.json) = 글 단위 판정 파일(404 · 신선도)을 다시 센 값

입력은 모두 Git 에 있는 파일이다(원문 · data/work 불필요).
출력: data/research/number_table/number_table.md · .json
"""

import argparse
import json
from collections import Counter
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
EVIDENCE_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
RUNS_DIR = PROJECT_ROOT / "data" / "research" / "incremental_collect" / "runs"
COMPANIES_FILE = (
    PROJECT_ROOT / "pipeline" / "experiments" / "incremental_collect" / "config" / "companies.json"
)
OUT_DIR = PROJECT_ROOT / "data" / "research" / "number_table"

# #240 "현재 상황" 표 — 제출 시점 게시본.
SUBMITTED = {
    "companies": 33,
    "combos": 79,
    "suggestions": 624,
    "blog_evidence": 788,
    "blog_evidence_unique": 740,
}
LABELS = {
    "companies": "회사",
    "combos": "회사×직무 조합",
    "suggestions": "제안",
    "blog_evidence": "블로그 근거 (조합별 합계)",
    "blog_evidence_unique": "블로그 근거 (고유 글)",
}
STATUSES = ("pass", "fail", "unknown")
STAGE_KEYS = (
    "total_unique_evidence",
    "stage_1_원문확보",
    "stage_2_측정가능",
    "stage_3_근거측정",
    "check_404",
    "check_신선도_오늘기준",
    "check_신선도_window기준",
    "전부_통과",
)


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def rate(passed: int, failed: int) -> str:
    return f"{passed / (passed + failed) * 100:.1f}%" if passed + failed else "-"


def count_published() -> dict:
    index = load_json(PUBLISHED_DIR / "index.json")
    counts = Counter()
    unique: set[str] = set()
    missing = []
    for company in index["companies"]:
        counts["companies"] += 1
        for job in company["jobs"]:
            path = PUBLISHED_DIR / company["slug"] / f"{job['slug']}.json"
            if not path.exists():
                missing.append(f"{company['slug']}/{job['slug']}")
                continue
            combo = load_json(path)
            counts["combos"] += 1
            counts["suggestions_new"] += len(combo["suggestions"]["new"])
            counts["suggestions_deepen"] += len(combo["suggestions"]["deepen"])
            for evidence in combo["evidence"]:
                if evidence["source"] == "blog":
                    counts["blog_evidence"] += 1
                    unique.add(evidence["id"])
    counts["suggestions"] = counts["suggestions_new"] + counts["suggestions_deepen"]
    counts["blog_evidence_unique"] = len(unique)
    return {**counts, "missing_files": missing}


def published_evidence() -> dict:
    """B 의 게시본 740건 검증. 단계 리포트가 없으면 글 단위 파일로 셀 수 있는 것만 낸다."""
    result: dict = {"checks": {}, "mismatches": []}

    dead = load_json(EVIDENCE_DIR / "dead_link_check.json")
    result["checks"]["404"] = dict(Counter(v["status"] for v in dead.values()))

    freshness = load_json(EVIDENCE_DIR / "freshness_check.json")
    rows = freshness["results"].values()
    result["freshness_as_of"] = freshness.get("as_of")
    result["checks"]["freshness_today"] = dict(Counter(v["status"] for v in rows))
    result["checks"]["freshness_window"] = dict(Counter(v["window_status"] for v in rows))
    result["total"] = len(dead)

    stage_path = EVIDENCE_DIR / "stage_report.json"
    if not stage_path.exists():
        result["stages"] = None
        return result

    stage = load_json(stage_path)
    # #262 형식(70d12d2). 칸 이름이 바뀌면 멈추지 않고 무엇이 없는지 대조에 적는다.
    missing = [key for key in STAGE_KEYS if key not in stage]
    if missing:
        result["stages"] = None
        result["mismatches"].append(
            f"stage_report.json 형식이 바뀌어 단계 표를 못 읽음 — 없는 칸: {', '.join(missing)}"
        )
        return result
    result["stages"] = stage
    expected = {
        "404": stage["check_404"],
        "freshness_today": stage["check_신선도_오늘기준"],
        "freshness_window": stage["check_신선도_window기준"],
    }
    for name, values in expected.items():
        recount = result["checks"][name]
        if {k: v for k, v in values.items() if v} != {k: v for k, v in recount.items() if v}:
            result["mismatches"].append(f"{name}: 단계 리포트 {values} ≠ 글 단위 파일 {recount}")
    if stage["total_unique_evidence"] != result["total"]:
        result["mismatches"].append(
            f"전체: 단계 리포트 {stage['total_unique_evidence']} ≠ 404 파일 {result['total']}"
        )

    # 요약 ↔ 원문도 글 단위 판정(#262 09359ba)이 있으면 다시 세서 단계 표와 견준다.
    grounding_path = EVIDENCE_DIR / "grounding_check.json"
    result["grounding_recounted"] = grounding_path.exists()
    if grounding_path.exists():
        grounding = load_json(grounding_path)
        reasons = Counter(v["reason"] for v in grounding.values())
        statuses = Counter(v["status"] for v in grounding.values())
        recount = {
            "no_original": reasons["no_original"],
            "no_focus": reasons["no_focus"],
            "non_korean": reasons["non_korean"],
            "pass": statuses["pass"],
            "fail": statuses["fail"],
        }
        reported = {
            "no_original": stage["stage_1_원문확보"]["no_original"],
            "no_focus": stage["stage_2_측정가능"].get("no_focus", 0),
            "non_korean": stage["stage_2_측정가능"]["non_korean"],
            "pass": stage["stage_3_근거측정"]["pass"],
            "fail": stage["stage_3_근거측정"]["fail"],
        }
        if recount != reported:
            result["mismatches"].append(
                f"요약 ↔ 원문: 단계 리포트 {reported} ≠ grounding_check.json {recount}"
            )
        if set(grounding) != set(dead):
            result["mismatches"].append("요약 ↔ 원문 판정 파일과 404 파일의 글 목록이 다름")
    return result


def latest_run() -> str:
    runs = sorted(RUNS_DIR.glob("*.json"), key=lambda p: load_json(p).get("as_of", ""))
    if not runs:
        raise SystemExit(f"실행 요약이 없습니다: {RUNS_DIR}")
    return runs[-1].stem


def new_articles(run_ids: list[str]) -> dict:
    """실행 요약을 하나 이상 읽는다. 뒤의 실행이 같은 회사를 덮어쓴다.

    막힌 회사만 `--only` 로 다시 돌린 실행(#270)을 본 실행에 합치기 위해서다.
    원문 레코드는 손대지 않고 요약만 합친다.
    """
    runs = [load_json(RUNS_DIR / f"{run_id}.json") for run_id in run_ids]
    merged: dict[str, tuple[dict, str]] = {}
    for run in runs:
        for report in run["companies"]:
            merged[report["company"]] = (report, run["run_id"])
    run_reports = list(merged.values())
    patched = {company: rid for company, (_, rid) in merged.items() if rid != runs[0]["run_id"]}
    companies = []
    totals = Counter()
    reasons = Counter()
    mismatches = []
    # 수집 중 예외가 난 회사는 리포트에 strategy · validation 없이 error 만 남는다(run_incremental.py).
    # 그 회사 때문에 나머지 회사의 검증 칸까지 꺼지지 않게 빼고 판단한다.
    collected_reports = [report for report, _ in run_reports if "error" not in report]
    has_validation = bool(collected_reports) and all("validation" in c for c in collected_reports)

    for report, _ in run_reports:
        counts = report.get("counts", {})
        extraction = report.get("extraction", {})
        validation = report.get("validation") or {}
        row = {
            "company": report["company"],
            "strategy": report.get("strategy"),
            "error": report.get("error"),
            "blocked_status": report.get("blocked_status"),
            "new_company": report.get("new_company", False),
            "new": counts.get("new", 0),
            "needs_review": counts.get("needs_review", 0),
            "seen": counts.get("seen", 0),
            "not_article": extraction.get("not_article", 0),
            **{status: validation.get(status, 0) for status in STATUSES},
            "non_korean": validation.get("reasons", {}).get("non_korean", 0),
        }
        companies.append(row)
        for key in ("new", "needs_review", "seen", "not_article", *STATUSES, "non_korean"):
            totals[key] += row[key]
        reasons.update(validation.get("reasons", {}))

        if has_validation and not row["error"]:
            collected = row["new"] + row["needs_review"]
            validated = sum(row[s] for s in STATUSES)
            if collected != validated:
                mismatches.append(
                    f"{row['company']}: 수집 {collected}(새 글 + 확인 필요) ≠ 검증 {validated}"
                )

    # 글 목록(RSS · sitemap)을 아예 못 받은 회사. "새 글 0건" 과 섞이면 안 된다.
    not_collected = [row["company"] for row in companies if row["strategy"] == "none"]
    errors = {row["company"]: row["error"] for row in companies if row["error"]}
    # 실행 요약에는 대상 회사 수가 남지 않는다. --only 로 일부만 돈 실행이면 합계가 작아지므로
    # 수집 설정의 회사 수와 견준다.
    configured = len(load_json(COMPANIES_FILE))

    return {
        "run_ids": run_ids,
        "run_id": " + ".join(run_ids),
        "as_of": runs[0].get("as_of"),
        "since": runs[0].get("since"),
        "patched": patched,
        "run_as_of": {run["run_id"]: run.get("as_of") for run in runs},
        # 첫 실행이 일부 회사만 돈 실행이면 --run 순서가 거꾸로일 가능성이 크다(#272 리뷰).
        "first_run_partial": len(runs) > 1 and len(runs[0]["companies"]) < configured,
        "has_validation": has_validation,
        "company_count": len(companies),
        "configured_count": configured,
        "not_collected": not_collected,
        "errors": errors,
        "companies": companies,
        "totals": dict(totals),
        "reasons": dict(reasons.most_common()),
        "mismatches": mismatches,
    }


def render(published: dict, evidence: dict, new: dict) -> str:
    lines = [
        "# 숫자 비교표 (#240 · #248)",
        "",
        (
            f"새 글 실행 `{new['run_id']}` (실행 {new['as_of']}, 기준일 {new['since']}, "
            f"회사 {new['company_count']}곳) · "
            f"신선도 기준일 {evidence['freshness_as_of']}"
        ),
        "",
        "    python pipeline/experiments/number_table/build_number_table.py"
        + "".join(f" --run {run_id}" for run_id in new["run_ids"]),
        "",
        "## 1. 제출 숫자 vs 현재 게시본",
        "",
        "| 지표 | 제출 | 현재 | 차이 |",
        "|---|---:|---:|---:|",
    ]
    for key, submitted in SUBMITTED.items():
        current = published.get(key, 0)
        lines.append(f"| {LABELS[key]} | {submitted} | {current} | {current - submitted:+d} |")
    lines += [
        "",
        (
            f"제안 {published['suggestions']}건 = 신규 {published['suggestions_new']} · "
            f"심화 {published['suggestions_deepen']}. 게시본은 새 글로 다시 만들지 않으므로"
            " 새 글은 아래 3번에 따로 센다."
        ),
    ]
    if published["missing_files"]:
        lines.append(
            f"\n⚠️ index 에는 있는데 파일이 없는 조합: {', '.join(published['missing_files'])}"
        )

    lines += ["", "## 2. 게시본 근거 (고유 글) — B 의 검증", ""]
    stage = evidence["stages"]
    total = evidence["total"]
    if stage:
        s1, s2, s3 = (
            stage["stage_1_원문확보"],
            stage["stage_2_측정가능"],
            stage["stage_3_근거측정"],
        )
        unmeasurable = s1["no_original"] + s2.get("no_focus", 0) + s2["non_korean"]
        lines += [
            "### 요약 ↔ 원문 (단계)",
            "",
            "| 단계 | 대상 | 통과 | 걸러짐 |",
            "|---|---:|---:|---:|",
            f"| 원문 확보 | {total} | {s1['확보']} | {s1['no_original']} (원문 없음) |",
            (
                f"| 측정 가능 | {s1['확보']} | {s2['측정가능']} | "
                f"{s1['확보'] - s2['측정가능']} (요약 없음 {s2.get('no_focus', 0)} · "
                f"비한국어 {s2['non_korean']}) |"
            ),
            f"| 근거 확인 | {s2['측정가능']} | {s3['pass']} | {s3['fail']} (기준 미달) |",
            "",
            (
                f"**대표 비율 {rate(s3['pass'], s3['fail'])} ({s3['pass']}/{s3['pass'] + s3['fail']})** "
                f"— 측정할 수 없었던 {unmeasurable}건은 분모에서 뺌"
            ),
            "",
        ]
    else:
        lines += [
            (
                "요약 ↔ 원문: `stage_report.json`(#262)을 읽지 못했습니다(없거나 형식이 다름 —"
                " 아래 대조 참고). 404 · 신선도만 냅니다."
            ),
            "",
        ]

    checks = evidence["checks"]
    dead = checks["404"]
    lines += [
        "### 독립 체크",
        "",
        "| 체크 | 통과 | 탈락 | 모름 | 통과 비율 |",
        "|---|---:|---:|---:|---:|",
        (
            f"| 404 (열리는가) | {dead.get('alive', 0) + dead.get('blocked', 0)} "
            f"(alive {dead.get('alive', 0)} · 브라우저로 확인 {dead.get('blocked', 0)}) "
            f"| {dead.get('gone', 0)} | {dead.get('unknown', 0)} "
            f"| {rate(dead.get('alive', 0) + dead.get('blocked', 0), dead.get('gone', 0))} |"
        ),
    ]
    for key, label in (
        ("freshness_window", "12개월 · 게시본 window 기준"),
        ("freshness_today", f"12개월 · {evidence['freshness_as_of']} 기준"),
    ):
        c = checks[key]
        lines.append(
            f"| {label} | {c.get('pass', 0)} | {c.get('fail', 0)} | {c.get('unknown', 0)} "
            f"| {rate(c.get('pass', 0), c.get('fail', 0))} |"
        )
    if stage:
        lines += [
            "",
            (
                f"다섯 조건(원문 · 한국어 · 근거 · 404 · window)을 모두 만족: "
                f"**{stage['전부_통과']}/{total}** — 모름도 통과로 치지 않은 보수적 숫자(탈락률 아님)"
            ),
        ]
        if "전부_통과_오늘기준_비교용" in stage:
            lines.append(
                f"(window 대신 {evidence['freshness_as_of']} 기준이면 "
                f"{stage['전부_통과_오늘기준_비교용']}/{total})"
            )

    t = new["totals"]
    lines += [
        "",
        "## 3. 새 글 — A 의 수집 + B 의 검증",
        "",
    ]
    if not new["has_validation"]:
        lines += ["⚠️ 이 실행은 검증(#249) 이전 형식이라 상태별 칸이 비어 있습니다.", ""]
    lines += [
        (
            f"새 글 **{t['new']}** · 확인 필요 {t['needs_review']} · 이미 본 글 {t['seen']} "
            f"· 본문 아님 {t['not_article']} · 글 목록을 못 받은 회사 {len(new['not_collected'])}곳"
        ),
        "",
        (
            f"검증 **통과 {t['pass']} · 실패 {t['fail']} · 모름 {t['unknown']}** "
            f"(비한국어 {t['non_korean']}) — 통과 비율 {rate(t['pass'], t['fail'])}, "
            f"모름은 비율에서 뺌"
            if new["has_validation"]
            else "검증 없음"
        ),
        "",
        "| 회사 | 방식 | 새 글 | 확인 필요 | 이미 본 글 | 통과 | 실패 | 모름 | 비한국어 |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]

    def checked(row: dict) -> str:
        if not new["has_validation"]:
            return "- | - | - | -"
        return f"{row['pass']} | {row['fail']} | {row['unknown']} | {row['non_korean']}"

    for row in new["companies"]:
        name = row["company"] + (" (새 회사)" if row["new_company"] else "")
        if row["company"] in new["patched"]:
            name += f" ← `{new['patched'][row['company']]}`"
        if row["error"] or row["strategy"] == "none":
            if row["error"]:
                reason = "수집 중 오류"
            elif row["blocked_status"]:
                reason = f"막힘({row['blocked_status']})"
            else:
                reason = "글 목록 못 받음"
            lines.append(f"| ⚠️ {name} | {reason} | - | - | - | - | - | - | - |")
            continue
        lines.append(
            f"| {name} | {row['strategy']} | {row['new']} | {row['needs_review']} | {row['seen']} "
            f"| {checked(row)} |"
        )
    lines.append(f"| **합계** | | {t['new']} | {t['needs_review']} | {t['seen']} | {checked(t)} |")
    if new["reasons"]:
        lines += [
            "",
            "### 이유별 (한 글에 여러 이유가 붙을 수 있어 합계가 위 표보다 클 수 있음)",
            "",
            "| 이유 | 건수 |",
            "|---|---:|",
            *(f"| `{code}` | {n} |" for code, n in new["reasons"].items()),
        ]

    lines += ["", "## 대조", ""]
    lines += [
        f"- 덮어씀: {company} ← `{run_id}` (실행 {new['run_as_of'][run_id]})"
        for company, run_id in new["patched"].items()
    ]
    if new["first_run_partial"]:
        lines.append(
            f"- ⚠️ 첫 `--run`(`{new['run_ids'][0]}`)이 일부 회사만 돈 실행입니다"
            " — 본 실행을 먼저, 다시 돈 실행을 뒤에 주세요"
        )
    if new["company_count"] < new["configured_count"]:
        lines.append(
            f"- ⚠️ 이 실행은 {new['company_count']}곳만 돌았습니다(수집 설정 {new['configured_count']}곳)"
            " — `--only` 로 일부만 돈 실행일 수 있으니 `--run <run_id>` 로 본 실행을 지정하세요"
        )
    lines += [f"- ⚠️ 수집 중 오류: {company} — {error}" for company, error in new["errors"].items()]
    if new["not_collected"]:
        lines.append(
            f"- ⚠️ 글 목록을 못 받은 회사 {len(new['not_collected'])}곳 — 새 글 0 이 아니라"
            f" 수집 실패: {', '.join(new['not_collected'])}"
        )
    if not new["has_validation"]:
        lines.append("- 이 실행은 검증 이전 형식이라 수집 ↔ 검증 대조를 하지 않았습니다")
    elif new["mismatches"]:
        lines += [f"- ⚠️ {m}" for m in new["mismatches"]]
    else:
        lines.append("- A 의 수집 건수와 B 의 검증 건수가 회사마다 맞습니다")
    if evidence["mismatches"]:
        lines += [f"- ⚠️ {m}" for m in evidence["mismatches"]]
    elif stage:
        lines.append(
            "- B 의 단계 리포트와 글 단위 판정 파일(요약 ↔ 원문 · 404 · 신선도)이 맞습니다"
            if evidence["grounding_recounted"]
            else "- B 의 단계 리포트와 글 단위 판정 파일(404 · 신선도)이 맞습니다"
        )
    else:
        lines.append("- B 의 단계 리포트가 없어 404 · 신선도는 글 단위 파일로만 셌습니다")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--run",
        action="append",
        help=(
            "data/research/incremental_collect/runs/<run>.json (기본: 가장 최근). "
            "여러 번 주면 뒤의 실행이 같은 회사를 덮어쓴다 — 막힌 회사만 다시 돈 실행을 합칠 때"
        ),
    )
    args = parser.parse_args()

    published = count_published()
    evidence = published_evidence()
    new = new_articles(args.run or [latest_run()])

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "number_table.json").write_text(
        json.dumps(
            {"published": published, "published_evidence": evidence, "new_articles": new},
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    markdown = render(published, evidence, new)
    (OUT_DIR / "number_table.md").write_text(markdown, encoding="utf-8")
    print(markdown)


if __name__ == "__main__":
    main()
