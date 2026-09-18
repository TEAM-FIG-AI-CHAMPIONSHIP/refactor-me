"""재분류된 Area 카탈로그로 ``data/published/index.json`` 을 다시 만든다.

전량 재생성 순서의 세 번째 단계다::

    ④ 재라벨(apply_responses) → 근거 재집계 → threshold → index.json → 제안 재생성

한 회사×직무의 근거 수는 ``c_an_input._areas_for_job`` 이 남기는 영역들의
고유 ``article_id`` 수다 — C안 프롬프트가 실제로 받는 재료와 같은 값이다.
이 수가 게시 게이트(``publishing_gate.DEFAULT_MIN_BLOG_EVIDENCE``)와 같은
기준 이상인 조합만 선언한다. 기준을 따로 두면 선언한 페이지가 게이트에
걸려 영원히 "준비 중"으로 남는다(#159 논의) — 그래서 값을 여기서 다시
정하지 않고 게이트에서 가져온다.

선언에서 빠진 조합은 ``data/published/{회사}/{직무}.json`` 도 지운다.
직무와 무관한 근거를 보여 주던 페이지가 그대로 남는 것을 막기 위해서다.

회사 이름·마크·로고·직무 이름은 지금의 ``published/index.json`` 에서
가져온다(정본은 fixtures 지만 게시 쪽이 이미 그 값을 복사해 갖고 있다).
선언 조합이 하나도 없는 회사는 목록에서 뺀다.

기본은 미리보기이고, 실제로 쓰고 지우려면 ``--apply`` 를 준다.

사용법:
  python3 pipeline/experiments/role_relabel/build_index.py           # 미리보기
  python3 pipeline/experiments/role_relabel/build_index.py --apply   # 실제 반영
"""

from __future__ import annotations

import argparse
import datetime as _dt
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.c_an_input import (  # noqa: E402
    _areas_for_job,
    load_area_companies_by_name,
)
from career_compass_pipeline.publishing_gate import DEFAULT_MIN_BLOG_EVIDENCE  # noqa: E402

AREA_DIR = REPO_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
PUBLISHED_ROOT = REPO_ROOT / "data" / "published"
INDEX_FILE = PUBLISHED_ROOT / "index.json"

# 이 재집계가 index.json 에 새로 더하는 출처 PR.
SOURCE_PR = 159


def article_ids(company_obj: dict, job_slug: str) -> set[str]:
    areas = _areas_for_job(company_obj, job_slug)
    return {ev["article_id"] for area in areas for ev in area["evidence"]}


def build(index: dict, areas_by_name: dict, published_root: Path, threshold: int):
    """새 index 와, 선언에서 빠진 (회사, 직무) 목록을 돌려준다."""
    companies: list[dict] = []
    dropped: list[tuple[str, str]] = []
    counts: dict[tuple[str, str], int] = {}

    for company in index["companies"]:
        entry = areas_by_name.get(company["name"])
        if entry is None:
            raise SystemExit(f"Area 데이터가 없는 회사: {company['name']}")
        company_obj = entry[0]

        jobs: list[dict] = []
        company_ids: set[str] = set()
        for job in company.get("jobs", []):
            ids = article_ids(company_obj, job["slug"])
            counts[(company["slug"], job["slug"])] = len(ids)
            if len(ids) < threshold:
                dropped.append((company["slug"], job["slug"]))
                continue
            jobs.append({**job, "evidenceCount": len(ids)})
            company_ids |= ids

        if not jobs:
            continue

        # published 여부는 지우기 전 디스크가 아니라 남는 조합 기준이다.
        has_file = any(
            (published_root / company["slug"] / f"{job['slug']}.json").exists()
            for job in jobs
        )
        companies.append(
            {
                **{k: v for k, v in company.items() if k != "jobs"},
                "evidenceCount": len(company_ids),
                "status": "published" if has_file else "collecting",
                "jobs": jobs,
            }
        )

    sources = list(index.get("sourcePullRequests") or [])
    if SOURCE_PR not in sources:
        sources.append(SOURCE_PR)

    new_index = {
        "generatedAt": _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sourcePullRequests": sources,
        "threshold": threshold,
        "pairCount": sum(len(c["jobs"]) for c in companies),
        "companies": companies,
    }
    return new_index, dropped, counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="index.json 을 쓰고 빠진 조합의 게시 파일을 지운다")
    parser.add_argument("--threshold", type=int, default=DEFAULT_MIN_BLOG_EVIDENCE)
    args = parser.parse_args()

    index = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    areas_by_name = load_area_companies_by_name(AREA_DIR)
    new_index, dropped, _ = build(index, areas_by_name, PUBLISHED_ROOT, args.threshold)

    to_delete = [
        PUBLISHED_ROOT / c / f"{j}.json"
        for c, j in dropped
        if (PUBLISHED_ROOT / c / f"{j}.json").exists()
    ]
    declared = {(c["slug"], j["slug"]) for c in new_index["companies"] for j in c["jobs"]}
    unpublished = sum(
        1 for c, j in declared if not (PUBLISHED_ROOT / c / f"{j}.json").exists()
    )

    print(f"기준: 근거 {args.threshold}편 이상")
    print(f"선언 {new_index['pairCount']}개 (회사 {len(new_index['companies'])}곳) — "
          f"이전 {sum(len(c['jobs']) for c in index['companies'])}개")
    print(f"선언에서 빠지는 조합 {len(dropped)}개, 그중 게시 파일이 있어 지울 것 {len(to_delete)}개")
    for path in to_delete:
        print(f"  - {path.relative_to(REPO_ROOT)}")
    print(f"선언했지만 아직 게시 파일이 없는 조합 {unpublished}개")

    if not args.apply:
        print("\n미리보기입니다. 실제로 쓰려면 --apply 를 주세요.")
        return 0

    for path in to_delete:
        path.unlink()
    for company_dir in PUBLISHED_ROOT.iterdir():
        if company_dir.is_dir() and not any(company_dir.iterdir()):
            company_dir.rmdir()
    INDEX_FILE.write_text(
        json.dumps(new_index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"\n{INDEX_FILE.relative_to(REPO_ROOT)} 을 다시 만들었습니다.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
