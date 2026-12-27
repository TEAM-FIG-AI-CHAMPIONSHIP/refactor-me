"""수집 실행 여러 개를 하나로 합친다 — 첫 갱신에서 RSS 가 기준일까지 닿지 않는 구간을 채우려고 (#341).

RSS 가 최근 10 ~ 20건만 주는 회사는 수집할 때마다 오래된 새 글이 목록에서 밀려난다. 그래서
9/12 이후 글을 다 모으려면 예전 수집(10/10 · 11/27)에만 남은 새 글을 오늘 수집에 더해야 한다.

- 기준은 가장 최근 수집(base)이다. base 의 레코드는 상태와 상관없이 그대로 둔다
- 예전 수집에서는 status 가 "new" 인 레코드만 가져온다
- 같은 글은 article_id 가 같거나, 같은 회사에서 제목이 같으면 같은 글로 본다.
  블로그 주소 체계가 바뀌면(채널톡 11/27 · 12/23) URL 로 만든 article_id 가 달라진다
"""

from __future__ import annotations

import copy
from collections.abc import Iterable


def title_key(record: dict) -> tuple[str, str]:
    """같은 회사 안에서 같은 글을 가리는 열쇠. 공백 차이는 무시한다."""
    return record.get("company", ""), " ".join((record.get("title") or "").split())


def merge_records(
    base: list[dict], older_runs: Iterable[tuple[str, list[dict]]]
) -> tuple[list[dict], list[tuple[str, dict]]]:
    """base 에 예전 수집의 새 글을 더한다. (합친 레코드, [(가져온 수집 ID, 더한 레코드)]) 를 돌려준다."""
    merged = list(base)
    seen_ids = {r["article_id"] for r in base}
    seen_titles = {title_key(r) for r in base if title_key(r)[1]}
    added: list[tuple[str, dict]] = []
    for run_id, records in older_runs:
        for record in records:
            if record.get("status") != "new":
                continue
            key = title_key(record)
            if record["article_id"] in seen_ids or (key[1] and key in seen_titles):
                continue
            merged.append(record)
            added.append((run_id, record))
            seen_ids.add(record["article_id"])
            if key[1]:
                seen_titles.add(key)
    return merged, added


def merge_report(base_report: dict, run_id: str, older_reports: dict[str, dict], added: list[tuple[str, dict]]) -> dict:
    """base 의 실행 보고에 더한 글의 건수 · 검증 결과를 보탠다. 회사 목록과 기준일은 base 그대로다."""
    report = copy.deepcopy(base_report)
    report["run_id"] = run_id
    report["merged_from"] = [
        {
            "run_id": older_id,
            "as_of": older.get("as_of"),
            "added": sum(1 for source, _ in added if source == older_id),
        }
        for older_id, older in older_reports.items()
    ]
    by_company: dict[str, list[dict]] = {}
    for _, record in added:
        by_company.setdefault(record["company"], []).append(record)
    for company in report.get("companies", []):
        extra = by_company.get(company["company"], [])
        if not extra:
            continue
        counts = company.setdefault("counts", {})
        counts["new"] = counts.get("new", 0) + len(extra)
        validation = company.setdefault("validation", {})
        for record in extra:
            status = (record.get("validation") or {}).get("status")
            status = status if status in ("pass", "fail") else "unknown"
            validation[status] = validation.get(status, 0) + 1
        company["merged_added"] = len(extra)
    return report
