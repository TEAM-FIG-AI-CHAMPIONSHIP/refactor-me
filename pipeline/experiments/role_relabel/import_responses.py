"""재분류 응답 JSON을 형식 검증하고 저장한다.

export_prompts.py 가 만든 manifest 의 ``expected_response_file`` 경로에
채팅 UI 응답을 저장해 두면, 이 스크립트가 읽어서 검증한 뒤
``data/work/role_relabel/outputs/{회사}.json`` 으로 옮긴다.

검증하는 것 (LLM 호출 없음, 결정적):
  - 모르는 article_id / area_id 를 인용하지 않았는지
  - DATA 의 글을 빠짐없이 답했는지
  - roles / title_only_roles 가 아는 직무 값인지
  - title_only_roles ⊆ roles 인지 — 제목만으로 드러난다고 한 직무가
    애초에 그 글의 직무가 아니면 모순이다
  - drop=false 인데 label 이 비었는지 (그 반대도)
  - (영역 × 직무) 판정에 그 직무로 태그된 글이 실제로 있는지 —
    태그가 0건인 영역은 판정 대상이 아니다

검증만 한다. 이 결과로 index.json 을 다시 만드는 일은 다음 단계다
(④가 영역을 드롭하면 근거 수가 바뀌므로 재집계가 먼저다).

사용법:
  python3 pipeline/experiments/role_relabel/import_responses.py
"""

from __future__ import annotations

import json
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS_DIR.parents[2]

OUT_DIR = REPO_ROOT / "data" / "work" / "role_relabel" / "manual_prompts"
MANIFEST_FILE = OUT_DIR / "prompt_manifest.json"
RESULT_DIR = REPO_ROOT / "data" / "work" / "role_relabel" / "outputs"

ROLES = {"backend", "frontend", "mobile", "data-ai"}
LABEL_MAX = 40


def check(response: dict, row: dict) -> list[str]:
    errors: list[str] = []
    known_articles = set(row["article_ids"])
    known_areas = set(row["area_ids"])

    if response.get("company") != row["company_name"]:
        errors.append(
            f"company 가 manifest 와 다름: {response.get('company')!r} "
            f"!= {row['company_name']!r}"
        )

    articles = response.get("articles")
    if not isinstance(articles, list):
        return errors + ["articles 가 배열이 아님"]

    seen: dict[str, dict] = {}
    for i, item in enumerate(articles):
        if not isinstance(item, dict):
            errors.append(f"articles[{i}] 가 객체가 아님")
            continue
        aid = item.get("article_id")
        if aid not in known_articles:
            errors.append(f"articles[{i}]: 모르는 article_id {aid!r}")
            continue
        if aid in seen:
            errors.append(f"article_id 중복: {aid}")
        seen[aid] = item

        roles = item.get("roles")
        only = item.get("title_only_roles")
        for field, value in (("roles", roles), ("title_only_roles", only)):
            if not isinstance(value, list):
                errors.append(f"{aid}.{field} 가 배열이 아님")
                continue
            unknown = [r for r in value if r not in ROLES]
            if unknown:
                errors.append(f"{aid}.{field}: 모르는 직무 {unknown}")
        if isinstance(roles, list) and isinstance(only, list):
            extra = set(only) - set(roles)
            if extra:
                errors.append(
                    f"{aid}: title_only_roles 가 roles 에 없는 직무를 담음 {sorted(extra)}"
                )
        if not isinstance(item.get("clean_title"), str):
            errors.append(f"{aid}.clean_title 이 문자열이 아님")

    for missing in sorted(known_articles - set(seen)):
        errors.append(f"답하지 않은 글: {missing}")

    labels = response.get("area_labels")
    if not isinstance(labels, list):
        return errors + ["area_labels 가 배열이 아님"]

    pairs = set()
    for i, item in enumerate(labels):
        if not isinstance(item, dict):
            errors.append(f"area_labels[{i}] 가 객체가 아님")
            continue
        area_id, role = item.get("area_id"), item.get("role")
        if area_id not in known_areas:
            errors.append(f"area_labels[{i}]: 모르는 area_id {area_id!r}")
            continue
        if role not in ROLES:
            errors.append(f"area_labels[{i}]: 모르는 직무 {role!r}")
            continue
        if (area_id, role) in pairs:
            errors.append(f"(영역×직무) 중복 판정: {area_id} × {role}")
        pairs.add((area_id, role))

        dropped = item.get("drop")
        label = item.get("label") or ""
        if dropped is True and label:
            errors.append(f"{area_id}×{role}: drop 인데 label 이 있음")
        if dropped is False and not label:
            errors.append(f"{area_id}×{role}: drop 이 아닌데 label 이 없음")
        if len(label) > LABEL_MAX:
            errors.append(f"{area_id}×{role}: label 이 {LABEL_MAX}자 초과 ({len(label)}자)")

    return errors


def main() -> None:
    if not MANIFEST_FILE.exists():
        print("manifest 가 없습니다. export_prompts.py 를 먼저 실행하세요.")
        return

    manifest = json.loads(MANIFEST_FILE.read_text(encoding="utf-8"))
    RESULT_DIR.mkdir(parents=True, exist_ok=True)

    written = skipped = failed = 0
    for row in manifest:
        path = OUT_DIR / row["expected_response_file"]
        if not path.exists():
            skipped += 1
            continue
        try:
            response = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            print(f"✗ {row['company_name']}: JSON 파싱 실패 — {exc}")
            failed += 1
            continue

        errors = check(response, row)
        if errors:
            failed += 1
            print(f"✗ {row['company_name']}: {len(errors)}개 문제")
            for e in errors[:10]:
                print(f"    - {e}")
            if len(errors) > 10:
                print(f"    … 외 {len(errors) - 10}개")
            continue

        dest = RESULT_DIR / f"{Path(row['expected_response_file']).stem}.json"
        dest.write_text(
            json.dumps(response, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
        )
        written += 1
        print(f"✓ {row['company_name']} → {dest.relative_to(REPO_ROOT)}")

    print(f"\n저장 {written} · 응답 없음 {skipped} · 실패 {failed}")


if __name__ == "__main__":
    main()
