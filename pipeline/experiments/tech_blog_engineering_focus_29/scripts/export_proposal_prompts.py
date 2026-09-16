"""generate_project_proposals.py와 같은 3단계(프로젝트 방향 제안 생성)를
API 호출 없이, Grok/claude.ai 같은 채팅 UI에 직접 붙여넣는 방식으로
돌릴 때 쓴다. export_manual_focus_prompts.py / export_content_focus_prompts.py
와 같은 패턴이다.

  1. 이 스크립트가 Area별로 프롬프트 .txt 파일과 manifest를 만든다.
  2. 각 프롬프트 파일을 그대로 복사해 새 대화에 붙여넣는다.
  3. 응답으로 나온 JSON을 manifest의 expected_response_file 경로 그대로
     저장한다.
  4. import_proposal_responses.py를 실행하면 응답을 검증(모르는
     article_id 인용, 최소 개수 등)하고 근거 검증(원문에 실제로 있는
     인용인지)까지 거쳐 커밋되는 Area JSON에 병합한다.

이미 proposals가 있는 Area, 본문 캐시가 부족한 Area는 건너뛴다
(generate_project_proposals.py와 동일한 기준).

사용법:
  python3 export_proposal_prompts.py
  python3 export_proposal_prompts.py --company "가비아"
"""

import argparse
import json

from pathlib import Path

from generate_project_proposals import (
    AREA_FILES,
    MIN_ARTICLES_WITH_CONTENT,
    PILOT_FILE,
    RESEARCH_DIR,
    SYSTEM_PROMPT,
    build_payload,
    load_content_cache,
    load_json,
    safe_filename,
)


PROJECT_ROOT = Path(__file__).resolve().parents[4]

MANUAL_DIR = (
    PROJECT_ROOT
    / "data"
    / "work"
    / "tech_blog_engineering_focus_29"
    / "manual_prompts"
)

PROMPT_DIR = MANUAL_DIR / "proposals"

MANIFEST_FILE = MANUAL_DIR / "proposal_manifest.json"

OUTPUT_FORMAT_SPEC = (
    '{"new_proposals": [{"title": "...", "description": "...", '
    '"evidence": [{"article_id": "...", "quote": "..."}]}, ...], '
    '"deep_dive_proposals": [{"title": "...", "description": "...", '
    '"evidence": [{"article_id": "...", "quote": "..."}]}, ...]}'
)


def save_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def build_prompt_text(company, area, articles):
    payload = build_payload(area, articles)

    header_lines = [
        (
            "아래는 한 회사의 기술블로그 Area(반복해서 다루는 엔지니어링 "
            "영역) 하나와, 그 Area에 속한 게시글 본문 전체입니다."
        ),
        f"회사: {company}",
        "",
        "다음 SYSTEM 규칙에 따라 프로젝트 방향 제안을 작성하세요.",
        "",
        "출력은 다른 설명 없이 JSON 객체 하나만, 코드블록(```) 없이 "
        "다음 형식 그대로 출력하세요:",
        OUTPUT_FORMAT_SPEC,
        "",
        (
            "evidence의 article_id는 반드시 DATA에 있는 article_id "
            "중 하나여야 합니다 (새로 만들지 마세요)."
        ),
        "",
        "=== SYSTEM ===",
        SYSTEM_PROMPT.strip(),
        "",
        "=== DATA ===",
        json.dumps(payload, ensure_ascii=False, indent=2),
    ]

    return "\n".join(header_lines)


def find_targets(company_allowlist=None):
    files = [RESEARCH_DIR / name for name in AREA_FILES] + [RESEARCH_DIR / PILOT_FILE]

    targets = []

    for path in files:
        if not path.exists():
            continue

        data = load_json(path)

        for company_obj in data:
            company = company_obj["company"]

            if company_allowlist and company not in company_allowlist:
                continue

            content_by_id = load_content_cache(company)

            for area in company_obj.get("areas") or []:
                if "proposals" in area:
                    continue

                evidence = area.get("evidence") or []

                articles = [
                    {
                        "article_id": ev["article_id"],
                        "title": ev.get("title", ""),
                        "content": content_by_id[ev["article_id"]],
                    }
                    for ev in evidence
                    if ev["article_id"] in content_by_id
                ]

                if len(articles) < MIN_ARTICLES_WITH_CONTENT:
                    continue

                targets.append(
                    {
                        "source_file": str(path.relative_to(PROJECT_ROOT)),
                        "company": company,
                        "area_id": area["id"],
                        "area_name": area["area_name"],
                        "area_description": area.get("area_description", ""),
                        "articles": articles,
                    }
                )

    return targets


def main():
    parser = argparse.ArgumentParser(
        description="Area별 프로젝트 방향 제안 프롬프트를 채팅 UI용으로 만든다"
    )
    parser.add_argument(
        "--company",
        action="append",
        default=None,
        help="이 회사만 대상으로 (반복 지정 가능, 기본: 전부)",
    )
    args = parser.parse_args()

    company_allowlist = set(args.company) if args.company else None

    targets = find_targets(company_allowlist)

    if not targets:
        print("대상 Area가 없습니다 (이미 다 됐거나 본문 캐시가 부족합니다).")
        return

    PROMPT_DIR.mkdir(parents=True, exist_ok=True)

    manifest = []

    for target in targets:
        filename = (
            f"{safe_filename(target['company'])}__{target['area_id']}.txt"
        )

        file_path = PROMPT_DIR / filename

        text = build_prompt_text(
            target["company"],
            {
                "area_name": target["area_name"],
                "area_description": target["area_description"],
            },
            target["articles"],
        )

        with open(file_path, "w", encoding="utf-8") as f:
            f.write(text)

        manifest.append(
            {
                "source_file": target["source_file"],
                "company": target["company"],
                "area_id": target["area_id"],
                "area_name": target["area_name"],
                "article_ids": [a["article_id"] for a in target["articles"]],
                "prompt_file": str(file_path.relative_to(PROJECT_ROOT)),
                "expected_response_file": f"proposal_responses/{filename.replace('.txt', '.json')}",
            }
        )

    save_json(MANIFEST_FILE, manifest)

    print("=" * 60)
    print("프로젝트 방향 제안 프롬프트 생성 완료")
    print("=" * 60)
    print("Area 수:", len(manifest))
    print("저장 위치:", PROMPT_DIR)
    print("매니페스트:", MANIFEST_FILE)
    print()
    print(
        "각 프롬프트를 채팅 UI에 붙여넣고, 응답 JSON을 manifest의 "
        "expected_response_file 경로 그대로 저장한 뒤 "
        "import_proposal_responses.py를 실행하세요."
    )


if __name__ == "__main__":
    main()
