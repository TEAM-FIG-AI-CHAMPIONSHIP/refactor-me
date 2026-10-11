"""게시된 Analysis에 ``counts.job``(Area 매칭 공고 건수)만 채워 넣습니다.

``run_publish.py`` 는 ``data/work/c_an_outputs`` (gitignore) 에서 제안을
다시 변환하므로 그 폴더가 없거나 옛 회차면 제안까지 바뀝니다. 이 스크립트는
``data/published`` 의 기존 파일을 읽어 ``domains[].counts.job`` 만 바꾸고(칩 이름에 매칭 토큰이 없으면 ``job`` 을 지웁니다)
나머지는 그대로 둡니다. 여러 번 돌려도 결과가 같습니다.

실행 (저장소 루트에서)::

    python pipeline/experiments/analysis_preview/run_backfill_job_counts.py

**더 쓰지 않습니다 (#281).** 공고는 분석 출처가 아니라 게시본에서 뺐습니다 — ``run_drop_job_evidence.py``.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.posting_counts import (  # noqa: E402
    apply_posting_counts,
    load_posting_counts,
    load_posting_tokens,
)

PUBLISHED_ROOT = REPO_ROOT / "data" / "published"
POSTING_MATCH_DIR = REPO_ROOT / "data" / "research" / "area_postings_match" / "json"


def main() -> int:
    sys.exit("#281: 공고 근거 · 칩 공고 수는 게시본에서 뺐습니다. 이 스크립트는 더 쓰지 않습니다 (run_drop_job_evidence.py)")
    index = json.loads((PUBLISHED_ROOT / "index.json").read_text(encoding="utf-8"))
    files = domains_total = domains_changed = 0
    missing: list[str] = []

    for company in index.get("companies", []):
        posting_counts = load_posting_counts(POSTING_MATCH_DIR, company["name"])
        if posting_counts is None:
            missing.append(company["name"])
            continue
        posting_tokens = load_posting_tokens(POSTING_MATCH_DIR, company["name"])
        for job in company.get("jobs", []):
            path = PUBLISHED_ROOT / company["slug"] / f"{job['slug']}.json"
            if not path.exists():
                continue
            analysis = json.loads(path.read_text(encoding="utf-8"))
            changed = apply_posting_counts(analysis, posting_counts, posting_tokens)
            files += 1
            domains_total += len(analysis["domains"])
            domains_changed += changed
            if changed:
                path.write_text(
                    json.dumps(analysis, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )

    print(f"파일 {files}개, 도메인 {domains_total}개 중 {domains_changed}개 갱신")
    if missing:
        print(f"매칭 파일 없음: {', '.join(missing)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
