"""export_proposal_prompts.py가 만든 프롬프트에 대한 채팅 UI 응답을
읽어서 커밋되는 Area JSON에 병합한다 (API 호출 없이 3단계를 돌리는
경로 — generate_project_proposals.py와 결과 형식·근거 검증 로직을
그대로 공유한다).

사용법:
  1. export_proposal_prompts.py가 만든 프롬프트 파일을 그대로 복사해
     Grok/claude.ai 새 대화에 붙여넣는다.
  2. 응답으로 나온 JSON 객체
     ({"new_proposals": [...], "deep_dive_proposals": [...]})를
     manifest의 expected_response_file 경로 그대로 저장한다:
     data/work/tech_blog_engineering_focus_29/manual_prompts/
       proposal_responses/<회사>__<area_id>.json
  3. 이 스크립트를 실행하면 저장된 응답 파일들을 찾아서 검증(JSON
     형식, 모르는 article_id 인용 없는지) 후, 근거 검증(인용이 실제
     본문에 있는지 — generate_project_proposals.verify_grounding과
     동일 로직)을 거쳐 병합한다. 문제 있는 응답은 조용히 잘못
     병합하지 않도록 건너뛰고 알려준다.
"""

import json

from pathlib import Path

from pydantic import ValidationError

from generate_project_proposals import (
    ProposalSet,
    acquire_lock,
    load_content_cache,
    load_json,
    release_lock,
    verify_grounding,
)


PROJECT_ROOT = Path(__file__).resolve().parents[4]

MANUAL_DIR = (
    PROJECT_ROOT
    / "data"
    / "work"
    / "tech_blog_engineering_focus_29"
    / "manual_prompts"
)

MANIFEST_FILE = MANUAL_DIR / "proposal_manifest.json"

RESPONSES_DIR = MANUAL_DIR / "proposal_responses"

MIN_NEW_PROPOSALS = 2

MIN_DEEP_PROPOSALS = 3


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def find_area(data, area_id):
    for company_obj in data:
        for area in company_obj.get("areas") or []:
            if area.get("id") == area_id:
                return company_obj, area

    return None, None


def main():
    if not MANIFEST_FILE.exists():
        print(
            "manifest 파일이 없습니다. "
            "export_proposal_prompts.py를 먼저 실행하세요."
        )
        return

    manifest_rows = load_json(MANIFEST_FILE)

    acquire_lock()

    try:
        by_file = {}

        for row in manifest_rows:
            by_file.setdefault(row["source_file"], []).append(row)

        merged_count = 0
        skipped = []

        for source_file, rows in by_file.items():
            path = PROJECT_ROOT / source_file
            data = load_json(path)
            file_changed = False

            for row in rows:
                label = f"{row['company']} / {row['area_name']}"

                response_path = MANUAL_DIR / row["expected_response_file"]

                if not response_path.exists():
                    skipped.append((label, "응답 파일 없음"))
                    continue

                try:
                    raw = load_json(response_path)
                except json.JSONDecodeError as e:
                    skipped.append((label, f"JSON 파싱 실패: {e}"))
                    continue

                try:
                    result = ProposalSet.model_validate(raw)
                except ValidationError as e:
                    skipped.append((label, f"형식이 안 맞음: {e.errors()[:1]}"))
                    continue

                expected_ids = set(row["article_ids"])

                unknown_ids = {
                    ev.article_id
                    for proposal in (
                        result.new_proposals + result.deep_dive_proposals
                    )
                    for ev in proposal.evidence
                    if ev.article_id not in expected_ids
                }

                if unknown_ids:
                    skipped.append(
                        (label, f"모르는 article_id 인용: {unknown_ids}")
                    )
                    continue

                content_by_id = load_content_cache(row["company"])

                result, dropped_evidence, dropped_proposals = verify_grounding(
                    result, content_by_id
                )

                company_obj, area = find_area(data, row["area_id"])

                if area is None:
                    skipped.append(
                        (label, "원본 Area를 못 찾음(파일이 그 사이 바뀐 듯)")
                    )
                    continue

                area["proposals"] = {
                    "new": [p.model_dump() for p in result.new_proposals],
                    "deep_dive": [
                        p.model_dump() for p in result.deep_dive_proposals
                    ],
                }

                file_changed = True
                merged_count += 1

                note = []

                if dropped_evidence or dropped_proposals:
                    note.append(
                        f"근거 검증: evidence {dropped_evidence}건, "
                        f"제안 {dropped_proposals}건 제거됨"
                    )

                if (
                    len(result.new_proposals) < MIN_NEW_PROPOSALS
                    or len(result.deep_dive_proposals) < MIN_DEEP_PROPOSALS
                ):
                    note.append(
                        f"개수 부족(신규 {len(result.new_proposals)}, "
                        f"심화 {len(result.deep_dive_proposals)}) — "
                        "그대로 저장했지만 나중에 게이트에서 걸러질 수 있음"
                    )

                print(
                    f"[병합완료] {label}"
                    + (f" — {'; '.join(note)}" if note else "")
                )

            if file_changed:
                save_json(path, data)
                print(f"저장: {path}")
    finally:
        release_lock()

    print()
    print("=" * 60)
    print("완료")
    print("=" * 60)
    print("병합:", merged_count)

    if skipped:
        print()
        print(f"건너뜀 ({len(skipped)}건):")

        for label, reason in skipped:
            print(f"  - {label}: {reason}")


if __name__ == "__main__":
    main()
