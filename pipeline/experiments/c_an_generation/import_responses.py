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

from career_compass_pipeline.suggestion_wording import (
    card_label,
    strip_trailing_period,
    wording_problems,
)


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


MAX_NEW_SUGGESTIONS = 6
MAX_DEEPEN_SUGGESTIONS = 6
MIN_NEW_SUGGESTIONS = 2
MIN_DEEPEN_SUGGESTIONS = 3
"""개수 기준(#159). 상한은 **거부**, 하한은 **경고**다.

하한을 거부로 두면 규칙 4("안 나오면 적게 내세요 — 게시되지 않는 편이
억지 제안보다 낫습니다")와 정면으로 부딪힌다. 거부 → 재생성이라, 얇은
조합에서 모델이 하한을 맞추려 억지 제안을 만드는 쪽으로 다시 몰린다
(표본에서 실제로 근거 2편짜리 조합이 제안 9개를 냈다). 그래서 하한
미달은 그대로 가져오되 "게시 제외 후보"로 보고만 한다 — 실제 제외
여부는 게시 게이트의 몫이고, 지금 게이트는 신규 1개·블로그 근거 2편만
본다(``publishing_gate.py`` 와 ``test_gate_publishes_below_validate_
analysis_default_minimums`` 참고).
"""


def _count_problems(suggestions: "Suggestions") -> tuple[Optional[str], list[str]]:
    """개수 기준 위반을 (거부 사유, 경고 목록) 으로 나눠 돌려준다."""
    n_new, n_deepen = len(suggestions.new), len(suggestions.deepen)

    if n_new > MAX_NEW_SUGGESTIONS:
        return f"신규 제안 {n_new}개 — 상한 {MAX_NEW_SUGGESTIONS}개 초과", []
    if n_deepen > MAX_DEEPEN_SUGGESTIONS:
        return f"심화 제안 {n_deepen}개 — 상한 {MAX_DEEPEN_SUGGESTIONS}개 초과", []

    warnings = []
    if n_new < MIN_NEW_SUGGESTIONS:
        warnings.append(f"신규 {n_new}개 < 하한 {MIN_NEW_SUGGESTIONS}개")
    if n_deepen < MIN_DEEPEN_SUGGESTIONS:
        warnings.append(f"심화 {n_deepen}개 < 하한 {MIN_DEEPEN_SUGGESTIONS}개")
    return None, warnings


def _evidence_outside_area(
    suggestions: "Suggestions", area_article_ids: dict[str, list[str]]
) -> Optional[str]:
    """규칙 7 — 근거를 ``domainId`` 로 고른 그 영역의 글에서만 가져왔는지.

    ``_unknown_ids`` 는 조합 전체의 article_id 집합만 봐서, 같은 회사·
    직무의 **다른 영역** 글을 근거로 끌어와도 통과한다. 화면에서 라벨
    옆 숫자는 그 영역에 담긴 글을 세는 숫자라, 그렇게 되면 숫자가 라벨이
    말하는 것을 세지 않는다.

    manifest 가 오래돼 ``area_article_ids`` 가 없으면 건너뛴다.
    """
    if not area_article_ids:
        return None

    strays = set()
    for draft in [*suggestions.new, *suggestions.deepen]:
        allowed = set(area_article_ids.get(draft.domainId) or [])
        for ev in draft.evidence:
            if ev.article_id not in allowed:
                strays.add(f"{draft.domainId} ← {ev.article_id}")
    if strays:
        return f"영역 밖 글을 근거로 씀(규칙 7): {sorted(strays)}"
    return None


def _experience_problems(
    suggestions: "Suggestions", valid_item_ids: list[str]
) -> tuple[Optional[str], list[str]]:
    """경험 항목 id 가 카탈로그에 있는지(#140/#166)."""
    if not valid_item_ids:
        return None, []

    valid = set(valid_item_ids)
    unknown = set()
    empty = 0
    for draft in suggestions.new:
        unknown |= {i for i in draft.coversItemIds if i not in valid}
        if not draft.coversItemIds:
            empty += 1
    for draft in suggestions.deepen:
        unknown |= {i for i in draft.fromItemIds if i not in valid}
        if not draft.fromItemIds:
            empty += 1

    if unknown:
        return f"경험 카탈로그에 없는 item id 인용: {sorted(unknown)}", []
    return None, ([f"경험 항목이 빈 제안 {empty}개"] if empty else [])


def _wording_problems(suggestions: "Suggestions") -> list[str]:
    """제목 칸 끝맺음 · 괄호 등 문구 형식(#252, ``docs/suggestion-wording.md``)을 알립니다.

    **응답을 거부하지 않습니다.** 카드 한 장의 끝맺음 때문에 비싼 생성 응답 전체를 버리면
    잃는 것이 더 큽니다. 고치는 자리는 갱신 PR 의 세션 다시 쓰기이고, 그래서 어느 카드가
    무엇이 틀렸는지(``new[2] "…로그 수집기": …``)를 알립니다. 끝 마침표는 변환기가 떼므로
    뗀 뒤에 봅니다.
    """
    found: list[str] = []
    cards = [("new", i, {"title": d.title}) for i, d in enumerate(suggestions.new)] + [
        ("deepen", i, {"from": d.from_, "to": d.to}) for i, d in enumerate(suggestions.deepen)
    ]
    for kind, index, card in cards:
        card = {field: strip_trailing_period(value) for field, value in card.items()}
        errors, warnings = wording_problems(kind, card)
        found += [f"{card_label(kind, index, card)}: {m}" for m in errors + warnings]
    return found


def main() -> None:
    if not MANIFEST_FILE.exists():
        print("manifest 파일이 없습니다. export_prompts.py를 먼저 실행하세요.")
        return

    manifest_rows = load_json(MANIFEST_FILE)

    imported = 0
    skipped: list[tuple[str, str]] = []
    warned: list[tuple[str, list[str]]] = []
    wording_warned: list[tuple[str, list[str]]] = []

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

        reason = _evidence_outside_area(
            result.suggestions, row.get("area_article_ids") or {}
        )
        if reason:
            skipped.append((label, reason))
            continue

        reason, count_warnings = _count_problems(result.suggestions)
        if reason:
            skipped.append((label, reason))
            continue

        reason, exp_warnings = _experience_problems(
            result.suggestions, row.get("experience_item_ids") or []
        )
        if reason:
            skipped.append((label, reason))
            continue

        wording_warnings = _wording_problems(result.suggestions)
        row_warnings = count_warnings + exp_warnings
        if wording_warnings:
            wording_warned.append((label, wording_warnings))
        if row_warnings:
            warned.append((label, row_warnings))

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

    if warned:
        print()
        print(f"게시 제외 후보 ({len(warned)}건) — 가져오기는 했습니다:")
        for label, reasons in warned:
            print(f"  - {label}: {', '.join(reasons)}")
        print(
            "    규칙 4 대로 적게 낸 결과일 수 있습니다. 재생성하지 말고 "
            "게시 여부만 팀에서 판단하세요."
        )

    if wording_warned:
        print()
        print(
            f"문구 형식 ({len(wording_warned)}건) — 가져오기는 했습니다. "
            "갱신 PR 의 세션 다시 쓰기에서 고칩니다(plain_wording/README.md):"
        )
        for label, reasons in wording_warned:
            print(f"  - {label}")
            for reason in reasons:
                print(f"      {reason}")

    print()
    print(
        "다음: python pipeline/experiments/analysis_preview/run_preview.py 로 "
        "근거 인용 검증·게시 판정까지 확인하세요."
    )


if __name__ == "__main__":
    main()
