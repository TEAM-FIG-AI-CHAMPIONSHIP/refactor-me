"""export_prompts.py가 만든 프롬프트에 대한 채팅 UI 응답을 읽어서
``data/work/c_an_outputs/{company}/{job}.json``(C_AN_SCHEMA.md 형식)으로
저장한다.

import_proposal_responses.py(#124, Area 단위)와 같은 자리지만, 이
스크립트는 형식·참조 무결성만 가볍게 확인한다 — quote가 실제
engineering_focus에 있는지 검증하고 게시 여부를 정하는 것은
analysis_converter.py(#113)의 몫이다 (run_preview.py 실행 시 그대로
돈다). 여기서 걸러내는 건 "애초에 스키마가 안 맞는" / "이 회사·직무
재료에 없는 id를 인용한" 응답뿐이다.

사용법:
  1. export_prompts.py가 만든 프롬프트 파일을 그대로 복사해
     Grok/claude.ai 새 대화에 붙여넣는다.
  2. 응답으로 나온 JSON 객체를 manifest의 expected_response_file
     경로 그대로 저장한다:
     data/work/c_an_generation/manual_prompts/responses/<company>__<job>.json
  3. 이 스크립트를 실행하면 저장된 응답 파일들을 찾아서 검증 후
     data/work/c_an_outputs/{company}/{job}.json 으로 옮긴다.
  4. python pipeline/experiments/analysis_preview/run_preview.py 로
     실제 게시 판정까지 확인한다.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, ValidationError

SCRIPTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS_DIR.parents[2]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

MANUAL_DIR = REPO_ROOT / "data" / "work" / "c_an_generation" / "manual_prompts"
MANIFEST_FILE = MANUAL_DIR / "prompt_manifest.json"
RESPONSES_DIR = MANUAL_DIR / "responses"
OUTPUTS_DIR = REPO_ROOT / "data" / "work" / "c_an_outputs"


class SuggestionEvidence(BaseModel):
    article_id: str
    quote: str


class NewSuggestionDraft(BaseModel):
    title: str
    body: str
    steps: List[str]
    domainId: str
    coversItemIds: List[str] = []
    evidence: List[SuggestionEvidence]


class DeepenSuggestionDraft(BaseModel):
    # 응답 JSON은 "from"을 쓴다 (파이썬 예약어라 파이썬 쪽 필드명은 from_).
    model_config = ConfigDict(populate_by_name=True)

    from_: str = Field(alias="from")
    to: str
    body: str
    steps: List[str]
    domainId: str
    fromItemIds: List[str] = []
    evidence: List[SuggestionEvidence]


class NamePair(BaseModel):
    slug: str
    name: str


class GeneratorOutput(BaseModel):
    company: NamePair
    job: NamePair
    suggestions: "Suggestions"


class Suggestions(BaseModel):
    new: List[NewSuggestionDraft]
    deepen: List[DeepenSuggestionDraft]


GeneratorOutput.model_rebuild()


def load_json(path: Path) -> object:
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def _unknown_ids(
    suggestions: Suggestions, valid_article_ids: set[str], valid_area_ids: set[str]
) -> Optional[str]:
    all_drafts: list[NewSuggestionDraft | DeepenSuggestionDraft] = [
        *suggestions.new,
        *suggestions.deepen,
    ]
    unknown_domain = {d.domainId for d in all_drafts if d.domainId not in valid_area_ids}
    if unknown_domain:
        return f"모르는 domainId(Area id) 인용: {unknown_domain}"

    unknown_articles = {
        ev.article_id
        for d in all_drafts
        for ev in d.evidence
        if ev.article_id not in valid_article_ids
    }
    if unknown_articles:
        return f"모르는 article_id 인용: {unknown_articles}"

    return None


def main() -> None:
    if not MANIFEST_FILE.exists():
        print("manifest 파일이 없습니다. export_prompts.py를 먼저 실행하세요.")
        return

    manifest_rows = load_json(MANIFEST_FILE)

    imported = 0
    skipped: list[tuple[str, str]] = []

    for row in manifest_rows:
        label = f"{row['company_name']} / {row['job_name']}"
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
            result = GeneratorOutput.model_validate(raw)
        except ValidationError as e:
            skipped.append((label, f"형식이 안 맞음: {e.errors()[:1]}"))
            continue

        if result.company.slug != row["company_slug"] or result.job.slug != row["job_slug"]:
            skipped.append(
                (
                    label,
                    f"company/job이 manifest와 다름: "
                    f"{result.company.slug}/{result.job.slug}",
                )
            )
            continue

        reason = _unknown_ids(
            result.suggestions, set(row["article_ids"]), set(row["area_ids"])
        )
        if reason:
            skipped.append((label, reason))
            continue

        output = {
            "company": result.company.model_dump(),
            "job": result.job.model_dump(),
            "suggestions": {
                "new": [
                    {
                        "title": s.title,
                        "body": s.body,
                        "steps": s.steps,
                        "domainId": s.domainId,
                        "coversItemIds": s.coversItemIds,
                        "evidence": [e.model_dump() for e in s.evidence],
                    }
                    for s in result.suggestions.new
                ],
                "deepen": [
                    {
                        "from": s.from_,
                        "to": s.to,
                        "body": s.body,
                        "steps": s.steps,
                        "domainId": s.domainId,
                        "fromItemIds": s.fromItemIds,
                        "evidence": [e.model_dump() for e in s.evidence],
                    }
                    for s in result.suggestions.deepen
                ],
            },
        }

        out_path = OUTPUTS_DIR / row["company_slug"] / f"{row['job_slug']}.json"
        save_json(out_path, output)
        imported += 1
        print(
            f"[가져옴] {label} — 신규 {len(result.suggestions.new)}개, "
            f"심화 {len(result.suggestions.deepen)}개 → {out_path.relative_to(REPO_ROOT)}"
        )

    print()
    print("=" * 60)
    print("완료")
    print("=" * 60)
    print("가져옴:", imported)

    if skipped:
        print()
        print(f"건너뜀 ({len(skipped)}건):")
        for label, reason in skipped:
            print(f"  - {label}: {reason}")

    print()
    print(
        "다음: python pipeline/experiments/analysis_preview/run_preview.py 로 "
        "근거 인용 검증·게시 판정까지 확인하세요."
    )


if __name__ == "__main__":
    main()
