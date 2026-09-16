"""이미 Area evidence에 article_id/title/url이 확정돼 있지만
engineering_focus가 없는 게시글을, 로컬 재수집으로는 채울 수 없을 때
쓴다 (재수집하면 article_id가 달라져서 기존 evidence와 안 맞음 — RSS가
그새 새 글로 바뀌었거나, 애초에 다른 방식으로 수집된 URL이라 그렇다).

article_id/title/url은 이미 확정된 값을 그대로 쓰고, Grok/claude.ai 같은
웹 브라우징 가능한 채팅 UI에게 그 URL을 직접 열어서 두 가지를 뽑게 한다:

  1. 본문 전문 (거의 그대로, 요약 아님) - 로컬에만 남기고 커밋하지 않는다
     (data/work/.../manual_content/<회사>.json)
  2. engineering_focus 한 문장 - 기존 파이프라인과 같은 규칙으로,
     커밋되는 data/research/.../engineering_focus/<회사>.json에 합쳐진다

사용:
  python3 export_content_focus_prompts.py
  python3 export_content_focus_prompts.py --company "가비아" --company "구름"
"""

import argparse
import json

from pathlib import Path

import sys

SCRIPTS_DIR = Path(__file__).resolve().parent

sys.path.insert(
    0,
    str(SCRIPTS_DIR)
)

from extract_engineering_focus import SYSTEM_PROMPT  # noqa: E402


PROJECT_ROOT = Path(__file__).resolve().parents[4]

RESEARCH_DIR = (
    PROJECT_ROOT
    / "data"
    / "research"
    / "tech_blog_engineering_focus_29"
)

FOCUS_DIR = (
    RESEARCH_DIR
    / "engineering_focus"
)

OUTPUT_DIR = (
    PROJECT_ROOT
    / "data"
    / "work"
    / "tech_blog_engineering_focus_29"
    / "manual_prompts"
)

PROMPT_DIR = (
    OUTPUT_DIR
    / "content_focus"
)

MANIFEST_FILE = (
    OUTPUT_DIR
    / "content_focus_manifest.json"
)

# 브라우징까지 시키는 작업이라 순수 텍스트 프롬프트보다 훨씬 무겁다.
# 한 번에 너무 많이 시키면 일부 URL을 건너뛰거나 대충 채울 위험이 커서,
# engineering_focus 전용 프롬프트(80건)보다 훨씬 작게 자른다.
MAX_ARTICLES_PER_FILE = 20


def safe_filename(name):
    return (
        name
        .replace("/", "_")
        .replace(" ", "_")
    )


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def load_covered_article_ids():
    covered = set()

    if FOCUS_DIR.exists():
        for company_file in FOCUS_DIR.glob("*.json"):
            for item in load_json(company_file):
                covered.add(item["article_id"])

    return covered


def load_all_companies():
    companies = []

    for path in sorted(RESEARCH_DIR.glob("group*_areas.json")):
        companies.extend(load_json(path))

    pilot_file = RESEARCH_DIR / "track_b_pilot_areas.json"

    if pilot_file.exists():
        companies.extend(load_json(pilot_file))

    return companies


def find_missing_by_company(company_allowlist=None):
    covered = load_covered_article_ids()
    companies = load_all_companies()

    missing_by_company = {}

    for company_obj in companies:
        company = company_obj["company"]

        if (
            company_allowlist
            and company not in company_allowlist
        ):
            continue

        seen_ids = set()
        missing = []

        for area in company_obj.get("areas") or []:
            for ev in area.get("evidence") or []:
                article_id = ev.get("article_id")

                if (
                    not article_id
                    or article_id in seen_ids
                    or article_id in covered
                ):
                    continue

                seen_ids.add(article_id)

                missing.append(
                    {
                        "article_id": article_id,
                        "title": ev.get("title", ""),
                        "url": ev.get("url", "")
                    }
                )

        if missing:
            missing_by_company[company] = missing

    return missing_by_company


def build_prompt_text(
    company,
    part_index,
    part_count,
    articles
):
    payload = [
        {
            "article_id": a["article_id"],
            "title": a["title"],
            "url": a["url"]
        }
        for a in articles
    ]

    header_lines = [
        (
            "아래 게시글들은 article_id/title/url이 이미 확정돼 "
            "있습니다 (다른 데이터와 연결돼 있으니 article_id를 "
            "절대 새로 만들거나 바꾸지 마세요)."
        ),
        (
            f"회사: {company} "
            f"(조각 {part_index}/{part_count}, "
            f"이번 조각 {len(articles)}건)"
        ),
        "",
        "각 게시글마다 다음 두 가지를 하세요:",
        "",
        (
            "1. url을 실제로 열어서 본문을 읽고, 광고·내비게이션·"
            "댓글·관련글 추천을 제외한 실제 본문 텍스트를 "
            "요약하지 말고 거의 그대로(문단 구분 유지) 옮기세요. "
            "본문을 열 수 없거나 실제 게시글이 아니면(예: 404, "
            "로그인 필요, 카테고리/목록 페이지) 그 article_id는 "
            "content 배열에서 아예 빼고 engineering_focus에도 "
            "\"본문을 확인할 수 없음\"이라고 쓰세요."
        ),
        (
            "2. 읽은 본문을 바탕으로 아래 SYSTEM 규칙에 따라 "
            "engineering_focus 한 문장을 작성하세요."
        ),
        "",
        (
            "출력은 다른 설명 없이 JSON 객체 하나만 출력하세요. "
            "코드블록(```) 없이, 다음 형식 그대로:"
        ),
        (
            '{"content": [{"article_id": "...", "content": "..."}, ...], '
            '"engineering_focus": [{"article_id": "...", '
            '"engineering_focus": "..."}, ...]}'
        ),
        (
            "DATA에 있는 article_id를 두 배열 모두에 빠짐없이, "
            "정확히 한 번씩만 포함하세요 (본문을 못 읽은 것만 "
            "content에서 제외, engineering_focus에는 그래도 "
            "\"본문을 확인할 수 없음\"으로 포함)."
        ),
        "",
        "=== SYSTEM (engineering_focus 작성 규칙) ===",
        SYSTEM_PROMPT.strip(),
        "",
        "=== DATA ===",
        json.dumps(
            payload,
            ensure_ascii=False,
            indent=2
        )
    ]

    return "\n".join(header_lines)


def main():
    parser = argparse.ArgumentParser(
        description=(
            "engineering_focus가 없는 확정 evidence 게시글을 "
            "Grok/claude.ai가 직접 브라우징해서 본문+engineering_focus를 "
            "뽑도록 프롬프트 파일을 만든다"
        )
    )
    parser.add_argument(
        "--company",
        action="append",
        default=None,
        help="이 회사만 대상으로 (반복 지정 가능, 기본: 전부)"
    )
    args = parser.parse_args()

    company_allowlist = (
        set(args.company)
        if args.company
        else None
    )

    missing_by_company = find_missing_by_company(
        company_allowlist
    )

    if not missing_by_company:
        print("빠진 engineering_focus가 없습니다.")
        return

    PROMPT_DIR.mkdir(parents=True, exist_ok=True)

    manifest = []

    for company in sorted(missing_by_company.keys()):
        articles = missing_by_company[company]

        import math

        part_count = max(
            1,
            math.ceil(
                len(articles) / MAX_ARTICLES_PER_FILE
            )
        )

        chunk_size = math.ceil(
            len(articles) / part_count
        )

        safe_company = safe_filename(company)

        for part_index in range(1, part_count + 1):
            start = (part_index - 1) * chunk_size
            chunk = articles[start:start + chunk_size]

            if not chunk:
                continue

            text = build_prompt_text(
                company, part_index, part_count, chunk
            )

            filename = (
                f"{safe_company}__part{part_index}"
                f"of{part_count}.txt"
            )

            file_path = PROMPT_DIR / filename

            with open(file_path, "w", encoding="utf-8") as f:
                f.write(text)

            manifest.append(
                {
                    "company": company,
                    "part_index": part_index,
                    "part_count": part_count,
                    "article_count": len(chunk),
                    "article_ids": [
                        a["article_id"] for a in chunk
                    ],
                    "prompt_file": str(
                        file_path.relative_to(PROJECT_ROOT)
                    ),
                    "expected_response_file": (
                        f"content_focus_responses/"
                        f"{safe_company}__part{part_index}"
                        f"of{part_count}.json"
                    )
                }
            )

    save_json(MANIFEST_FILE, manifest)

    print()
    print("=" * 60)
    print("CONTENT + FOCUS 브라우징 프롬프트 생성 완료")
    print("=" * 60)

    print("회사 수:", len(missing_by_company))
    print("생성된 파일 수:", len(manifest))
    print(
        "총 게시글 수:",
        sum(m["article_count"] for m in manifest)
    )

    print()
    for company, articles in sorted(
        missing_by_company.items(),
        key=lambda item: -len(item[1])
    ):
        print(f"  - {company}: {len(articles)}건")

    print()
    print("저장 위치:", PROMPT_DIR)
    print("매니페스트:", MANIFEST_FILE)


if __name__ == "__main__":
    main()
