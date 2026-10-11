"""게시된 Analysis 에 공고 근거(``source: "job"``)만 채워 넣습니다.

``run_backfill_job_counts.py`` 가 ``counts.job`` 을 채우는 것과 같은 모양입니다.
이 스크립트는 ``domains[].evidenceIds`` 와 ``evidence[]`` 만 바꾸고 나머지는
그대로 둡니다 — ``counts.job`` 도 건드리지 않습니다.

공고의 링크는 개별 공고 주소가 아니라 **회사 채용 페이지**입니다. 이유는
``posting_evidence.py`` 문서와 #210 참고 — 공고는 내려가는데 게시본은 정적이라
permalink 를 박아 두면 죽은 링크만 남습니다.

그 주소는 **``index.json`` 의 ``careersUrl`` 하나에서만** 옵니다. 사람이 30곳을
직접 열어 확인한 값입니다(#216). 공고 표에는 주소가 없으므로 사본이 어긋날 자리가
없습니다. ``careersUrl`` 이 없는 회사(크롤러가 닿지 못한 곳)는 건너뜁니다 —
주소 없이 제목만 올리면 "그 공고가 어디 있는지 확인할 길이 없다" 가 그대로
남습니다.

읽는 것은 커밋된 파일뿐입니다 (``data/research/area_postings_match/postings``).
공고 원본(``data/work``)은 읽지 않으므로 원본 없이도 돌고 결과가 같습니다.
표를 새로 뽑는 일은 ``area_postings_match`` 실험의 ``export_area_postings.py``
가 합니다.

여러 번 돌려도 결과가 같습니다. 두 번째부터는 0개 갱신입니다.

실행 (저장소 루트에서)::

    python pipeline/experiments/analysis_preview/run_backfill_job_evidence.py

**더 쓰지 않습니다 (#281).** 공고는 분석 출처가 아니라 게시본에서 뺐습니다 — ``run_drop_job_evidence.py``.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.posting_counts import load_posting_tokens  # noqa: E402
from career_compass_pipeline.posting_evidence import (  # noqa: E402
    apply_posting_evidence,
    load_area_postings,
)

PUBLISHED_ROOT = REPO_ROOT / "data" / "published"
POSTING_MATCH_DIR = REPO_ROOT / "data" / "research" / "area_postings_match" / "json"
AREA_POSTINGS_DIR = REPO_ROOT / "data" / "research" / "area_postings_match" / "postings"


def main() -> int:
    sys.exit("#281: 공고 근거 · 칩 공고 수는 게시본에서 뺐습니다. 이 스크립트는 더 쓰지 않습니다 (run_drop_job_evidence.py)")
    index = json.loads((PUBLISHED_ROOT / "index.json").read_text(encoding="utf-8"))
    files = files_changed = 0
    skipped: list[str] = []
    missing_url: list[str] = []

    for company in index.get("companies", []):
        area_postings = load_area_postings(AREA_POSTINGS_DIR, company["name"])
        if area_postings is None:
            skipped.append(company["name"])
            continue
        careers_url = company.get("careersUrl")
        if not careers_url:
            missing_url.append(company["name"])
            continue
        # 건수와 **같은 게이트**를 씁니다 — 칩 이름에 매칭 토큰이 없어
        # ``counts.job`` 이 지워진 영역에는 제목도 붙이지 않습니다.
        posting_tokens = load_posting_tokens(POSTING_MATCH_DIR, company["name"])

        for job in company.get("jobs", []):
            path = PUBLISHED_ROOT / company["slug"] / f"{job['slug']}.json"
            if not path.exists():
                continue
            analysis = json.loads(path.read_text(encoding="utf-8"))
            changed = apply_posting_evidence(
                analysis, area_postings, careers_url, posting_tokens
            )
            files += 1
            if changed:
                files_changed += 1
                path.write_text(
                    json.dumps(analysis, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )

    total = _count_job_evidence()
    print(f"파일 {files}개 중 {files_changed}개 갱신 · 공고 근거 {total}건")
    if skipped:
        print(f"공고 표 없음(건너뜀): {', '.join(skipped)}")
    if missing_url:
        print(f"채용 페이지 주소 없음(건너뜀): {', '.join(missing_url)}")
    return 0


def _count_job_evidence() -> int:
    """게시본 전체의 공고 근거 수. 리포트 줄에만 씁니다."""
    total = 0
    for path in sorted(PUBLISHED_ROOT.glob("*/*.json")):
        analysis = json.loads(path.read_text(encoding="utf-8"))
        total += sum(1 for e in analysis.get("evidence", []) if e.get("source") == "job")
    return total


if __name__ == "__main__":
    raise SystemExit(main())
