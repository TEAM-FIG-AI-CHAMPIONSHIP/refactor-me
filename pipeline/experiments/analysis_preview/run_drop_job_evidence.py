"""게시된 Analysis 에서 공고 근거(``source: "job"``)와 칩 공고 수(``counts.job``)를 뺍니다 (#281).

채용 공고는 분석 출처가 아니라는 팀 결정입니다. 화면은 이미 공고 수를 그리지
않았고(``DomainChips``), 데이터에만 남아 있었습니다.

- ``evidence[]`` 에서 공고 근거를 빼고, ``domains[].evidenceIds`` 에서 그 id 를 뺍니다
- ``domains[].counts`` 에서 ``job`` 키를 뺍니다
- 제안이 공고 근거를 인용하고 있으면 멈춥니다 — 빼면 인용이 깨지기 때문입니다
  (#281 시점에는 0개)
- ``index.json`` 의 ``evidenceCount`` 는 원래 블로그 근거만 세서 바꾸지 않습니다

공고를 다시 채우던 ``run_backfill_job_counts.py`` · ``run_backfill_job_evidence.py`` 는
더 쓰지 않고, ``run_publish.py`` 는 공고 매칭 수를 넘기지 않습니다.

여러 번 돌려도 결과가 같습니다. 두 번째부터는 0개 갱신입니다.

실행 (저장소 루트에서)::

    python pipeline/experiments/analysis_preview/run_drop_job_evidence.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
PUBLISHED_ROOT = REPO_ROOT / "data" / "published"


def drop_job(analysis: dict) -> tuple[dict, int, int]:
    """(고친 Analysis, 뺀 공고 근거 수, 뺀 counts.job 칸 수). 제안이 공고를 인용하면 ValueError."""
    job_ids = {e["id"] for e in analysis.get("evidence", []) if e.get("source") == "job"}
    for kind in ("new", "deepen"):
        for suggestion in (analysis.get("suggestions") or {}).get(kind, []):
            cited = job_ids & set(suggestion.get("evidenceIds", []))
            if cited:
                raise ValueError(f"제안 {suggestion.get('id')} 가 공고 근거 {sorted(cited)} 를 인용합니다")
    dropped_counts = 0
    for domain in analysis.get("domains", []):
        domain["evidenceIds"] = [i for i in domain.get("evidenceIds", []) if i not in job_ids]
        if "job" in (domain.get("counts") or {}):
            del domain["counts"]["job"]
            dropped_counts += 1
    analysis["evidence"] = [e for e in analysis.get("evidence", []) if e.get("source") != "job"]
    return analysis, len(job_ids), dropped_counts


def main() -> int:
    index = json.loads((PUBLISHED_ROOT / "index.json").read_text(encoding="utf-8"))
    files = changed = evidence_total = counts_total = 0
    for company in index.get("companies", []):
        for job in company.get("jobs", []):
            path = PUBLISHED_ROOT / company["slug"] / f"{job['slug']}.json"
            if not path.exists():
                continue
            files += 1
            before = path.read_text(encoding="utf-8")
            try:
                analysis, n_evidence, n_counts = drop_job(json.loads(before))
            except ValueError as error:
                print(f"{company['slug']}/{job['slug']}: {error} — 멈춥니다", file=sys.stderr)
                return 1
            after = json.dumps(analysis, ensure_ascii=False, indent=2) + "\n"
            if after != before:
                path.write_text(after, encoding="utf-8")
                changed += 1
                evidence_total += n_evidence
                counts_total += n_counts
    print(f"게시본 {files}개 중 {changed}개 갱신 · 공고 근거 {evidence_total}건 · counts.job {counts_total}칸 뺌")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
