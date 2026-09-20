"""게시된 Analysis의 ``evidenceIds`` 중복만 제자리에서 뺍니다 (#188).

``analysis_converter`` 가 모델이 준 인용을 중복 제거 없이 실어서, 같은 글을
두 번 인용한 제안 107개가 근거를 두 줄로 그리고 "근거 2건" 이라고 셌습니다.
변환 쪽은 고쳤지만 **이미 게시된 파일은 안 바뀝니다.**

``run_publish.py`` 로 다시 만들면 ``data/work/c_an_outputs`` (gitignore) 가
필요하고 제안 문장까지 달라집니다. 이 스크립트는 ``data/published`` 를 읽어
``evidenceIds`` 에서 중복만 빼고 나머지는 그대로 둡니다. 순서를 지키며 항목을
빼기만 하므로 여러 번 돌려도 결과가 같습니다.

실행 (저장소 루트에서)::

    python pipeline/experiments/analysis_preview/run_backfill_evidence_ids.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.aggregate import (  # noqa: E402
    dedupe_published_evidence_ids,
)

PUBLISHED_ROOT = REPO_ROOT / "data" / "published"


def main() -> int:
    index = json.loads((PUBLISHED_ROOT / "index.json").read_text(encoding="utf-8"))
    files = files_changed = lists_changed = 0

    for company in index.get("companies", []):
        for job in company.get("jobs", []):
            path = PUBLISHED_ROOT / company["slug"] / f"{job['slug']}.json"
            if not path.exists():
                continue
            analysis = json.loads(path.read_text(encoding="utf-8"))
            changed = dedupe_published_evidence_ids(analysis)
            files += 1
            lists_changed += changed
            if changed:
                files_changed += 1
                path.write_text(
                    json.dumps(analysis, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )

    print(f"파일 {files}개 중 {files_changed}개, 목록 {lists_changed}개에서 중복 제거")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
