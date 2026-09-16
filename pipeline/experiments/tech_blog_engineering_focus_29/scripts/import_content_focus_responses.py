"""export_content_focus_prompts.py가 만든 프롬프트에 대한 Grok/claude.ai
응답을 읽어서 두 곳에 나눠 저장한다.

  content         -> data/work/.../manual_content/<회사>.json (로컬만, 커밋 안 함)
  engineering_focus -> data/research/.../engineering_focus/<회사>.json (커밋됨,
                       기존 값과 article_id 기준으로 병합 — 있는 데이터는 안 지움)

사용법:
  1. export_content_focus_prompts.py가 만든 프롬프트 파일을 그대로 복사해
     Grok/claude.ai 새 대화에 붙여넣는다.
  2. 응답으로 나온 JSON 객체({"content": [...], "engineering_focus": [...]})를
     파일 하나로 저장한다 — manifest의 expected_response_file 경로 그대로:
     data/work/tech_blog_engineering_focus_29/manual_prompts/
       content_focus_responses/<회사>__partXofY.json
  3. 이 스크립트를 실행하면 저장된 응답 파일들을 찾아서
     검증(article_id 빠짐/중복/모르는 id 없는지, content·engineering_focus
     둘 다) 후 병합한다. 문제 있는 part는 조용히 잘못 병합하지 않도록
     건너뛰고 알려준다.
"""

import json

from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[4]

WORK_DIR = (
    PROJECT_ROOT
    / "data"
    / "work"
    / "tech_blog_engineering_focus_29"
)

MANUAL_DIR = (
    WORK_DIR
    / "manual_prompts"
)

MANIFEST_FILE = (
    MANUAL_DIR
    / "content_focus_manifest.json"
)

RESPONSES_DIR = (
    MANUAL_DIR
    / "content_focus_responses"
)

CONTENT_OUTPUT_DIR = (
    WORK_DIR
    / "manual_content"
)

FOCUS_OUTPUT_DIR = (
    PROJECT_ROOT
    / "data"
    / "research"
    / "tech_blog_engineering_focus_29"
    / "engineering_focus"
)

NO_CONTENT_MARKER = "본문을 확인할 수 없음"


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
        f.write("\n")


def validate_array(entries, expected_ids, key_field, label):
    """article_id 중복/모르는 id만 문제로 본다. 누락은 (content가 일부러
    빠질 수 있어서) 허용하고 개수만 알려준다."""
    by_id = {}
    duplicate_ids = set()
    unknown_ids = set()

    for entry in entries:
        article_id = entry.get("article_id")

        if not article_id:
            continue

        if article_id not in expected_ids:
            unknown_ids.add(article_id)
            continue

        if article_id in by_id:
            duplicate_ids.add(article_id)

        by_id[article_id] = entry.get(key_field, "")

    if duplicate_ids or unknown_ids:
        reasons = []

        if duplicate_ids:
            reasons.append(f"{label} 중복 {len(duplicate_ids)}건")

        if unknown_ids:
            reasons.append(f"{label} 모르는 id {len(unknown_ids)}건")

        return None, ", ".join(reasons)

    missing = len(expected_ids) - len(by_id)

    return by_id, (
        f"{label} 누락 {missing}건 (본문 확인 불가 등으로 정상일 수 있음)"
        if missing
        else None
    )


def main():
    if not MANIFEST_FILE.exists():
        print(
            "manifest 파일이 없습니다. "
            "export_content_focus_prompts.py를 먼저 실행하세요."
        )
        return

    manifest_rows = load_json(MANIFEST_FILE)

    content_by_company = {}
    focus_by_company = {}
    merged_parts = 0
    skipped_parts = []

    for row in manifest_rows:
        company = row["company"]
        part_label = (
            f"{company} part{row['part_index']}of{row['part_count']}"
        )

        response_path = (
            MANUAL_DIR / row["expected_response_file"]
        )

        if not response_path.exists():
            skipped_parts.append((part_label, "응답 파일 없음"))
            continue

        try:
            response = load_json(response_path)
        except json.JSONDecodeError as e:
            skipped_parts.append((part_label, f"JSON 파싱 실패: {e}"))
            continue

        if (
            not isinstance(response, dict)
            or "content" not in response
            or "engineering_focus" not in response
        ):
            skipped_parts.append(
                (
                    part_label,
                    '응답이 {"content": [...], "engineering_focus": '
                    "[...]} 형식이 아님"
                )
            )
            continue

        expected_ids = set(row["article_ids"])

        content_map, content_note = validate_array(
            response["content"],
            expected_ids,
            "content",
            "content"
        )

        focus_map, focus_note = validate_array(
            response["engineering_focus"],
            expected_ids,
            "engineering_focus",
            "engineering_focus"
        )

        if content_map is None or focus_map is None:
            reasons = [
                r for r in (
                    content_note if content_map is None else None,
                    focus_note if focus_map is None else None
                )
                if r
            ]
            skipped_parts.append(
                (part_label, "; ".join(reasons) or "검증 실패")
            )
            continue

        for article_id, content in content_map.items():
            content_by_company.setdefault(
                company, {}
            )[article_id] = content

        for article_id, focus in focus_map.items():
            if NO_CONTENT_MARKER in focus:
                continue

            focus_by_company.setdefault(
                company, {}
            )[article_id] = focus

        merged_parts += 1

        note_parts = [
            n for n in (content_note, focus_note) if n
        ]

        print(
            f"[병합완료] {part_label} "
            f"({len(content_map)}/{len(expected_ids)} content, "
            f"{len(focus_map)}/{len(expected_ids)} focus)"
            + (f" — {'; '.join(note_parts)}" if note_parts else "")
        )

    for company, id_to_content in content_by_company.items():
        out_path = (
            CONTENT_OUTPUT_DIR / f"{safe_filename(company)}.json"
        )

        existing = {}

        if out_path.exists():
            for item in load_json(out_path):
                existing[item["article_id"]] = item["content"]

        existing.update(id_to_content)

        merged = [
            {"article_id": k, "content": v}
            for k, v in sorted(existing.items())
        ]

        save_json(out_path, merged)

    for company, id_to_focus in focus_by_company.items():
        out_path = (
            FOCUS_OUTPUT_DIR / f"{safe_filename(company)}.json"
        )

        existing = {}

        if out_path.exists():
            for item in load_json(out_path):
                existing[item["article_id"]] = item["engineering_focus"]

        existing.update(id_to_focus)

        merged = [
            {"article_id": k, "engineering_focus": v}
            for k, v in sorted(existing.items())
        ]

        save_json(out_path, merged)

    print()
    print("=" * 60)
    print("완료")
    print("=" * 60)

    print("병합된 part:", merged_parts)
    print(
        "content 저장 회사:",
        len(content_by_company),
        "->",
        CONTENT_OUTPUT_DIR
    )
    print(
        "engineering_focus 저장 회사:",
        len(focus_by_company),
        "->",
        FOCUS_OUTPUT_DIR
    )

    if skipped_parts:
        print()
        print(f"건너뜀 ({len(skipped_parts)}건):")

        for label, reason in skipped_parts:
            print(f"  - {label}: {reason}")


if __name__ == "__main__":
    main()
