"""⑤ 영향받은 조합만 제안을 다시 만든다 — C안 프롬프트를 API 로 (#274 C).

갱신(--mode incremental) — 게시된 제안을 남기고, 바뀐 만큼만 더한다. 실제 API 로 full 과 견줘 본 뒤 기본으로 바꾼다
    처음부터 다시 쓰면(full) 새 글 1 ~ 2건에 페이지의 제안이 모두 바뀐다 — 시범 10조합에서
    94 → 83개, 그대로 남은 것 0개, 새 글을 인용한 것 15개였다. 그래서
    - 남김: 인용한 글이 영역에 남은 제안은 그대로(id 도 같다). 일부만 남으면 인용만 줄인다
    - 뺌: 인용한 글이 모두 빠진 제안(⑦ 12개월). 9월 변환기가 근거 0개 제안을 지우는 것과 같다
    - 더함: 새 글 몫 최대 2개 + 뺀 자리만큼. 새로 쓸 자리가 있는 영역만 싣는다
    - 바꿈: 페이지가 상한(6)에 차 있으면 새 글 제안은 같은 영역 · 같은 종류의 기존 카드보다
      나을 때만 그 카드와 바꾼다(replaces · replaceReason). 상한은 화면이 2열이라 읽기 위해 둔
      수라, 자리만을 이유로 맞는 카드를 빼지 않는다. 낫지 않으면 내지 않고 새 글은 근거로만 붙는다
    - 인용 보태기(citeMore): 새 글이 같은 영역의 남긴 카드를 뒷받침하면 카드 글은 그대로 두고 근거에
      새 글을 더한다(카드 하나에 하나). quote 는 9월과 같은 대조를 거치고, 못 넘으면 그 항목만 버린다.
      꽉 찬 페이지에서 새 글이 칩 숫자에만 들어가고 카드에서는 안 보이던 것(c-incr-1011)을 메운다
    남긴 제안은 출력의 "kept" 에 게시본 모양 그대로 싣고, ⑥ 이 더한 제안과 합쳐 검증 · 게이트를
    다시 본다. 루프 전 게시본은 --before-ref(기본 HEAD) 커밋에서 읽는다.

입력
    {loop_dir}/affected.json        ④ · ⑦ 이 남긴 영향받은 회사×직무 (B)
    group1~5_areas.json             ④ · ⑦ 이 고친 영역 파일 (c_an_input 이 직접 읽는다)
    data/work/incremental_collect/runs/<collect_run>/articles.json
                                    새 글 본문 — 9월 본문 캐시에 없어서 여기서 더 싣는다

출력
    data/work/refresh_loop/<loop_id>/c_an_outputs/<company>/<job>.json
                                    import_responses.py 와 같은 형식(C_AN_SCHEMA.md).
                                    ⑥ publish_refreshed.py 가 읽는다
    data/work/refresh_loop/<loop_id>/responses/<company>__<job>.json
                                    모델이 돌려준 원래 응답

프롬프트는 9월 C안 프롬프트(c_an_generation/export_prompts.py)를 그대로 쓴다. 손으로 붙여
넣던 한 덩어리를, 조합마다 같은 앞부분(형식 · SYSTEM 규칙)은 system 에 두어 캐싱하고
조합마다 다른 DATA 만 user 에 둔다 — 글자는 같고 놓는 자리만 다르다.

응답 검증은 import_responses.py 의 확인을 그대로 거친다(모르는 id · 영역 밖 근거 · 개수 ·
경험 카탈로그). 인용이 요약(engineering_focus)에 실제로 있는지와 게시 기준은 ⑥ 에서
analysis_converter 가 본다 — 9월과 같은 자리다.

멈추는 경우 (종료 코드가 0 이 아니면 run_refresh_loop.py 가 그 자리에서 멈춘다)
    2  근거 요약에 "기술 내용 없음" 표시가 있다 — ③ 의 거르기가 빠진 것이다
    3  토큰 한도를 넘는다 — 부르기 전에 입력 토큰을 세고, 출력 상한까지 더해 본다
    4  응답이 형식 · 검증을 통과하지 못했다 (한 번 다시 부른 뒤에도)

사용 정책 거부(stop_reason "refusal")는 형식 오류와 따로 다룬다(#274 A). 근거 본문이 정책에
걸리는 조합이 있다 — nhn-cloud/backend 는 CVE 를 재현하는 보안 글 본문 때문에 cyber 로 거부됐고,
응답에 text 가 없어 "JSON 파싱 실패" 로만 보였다. 거부되면 근거 본문(content)을 빼고 요약만 실어
한 번 더 부른다 — 인용은 요약에서 뽑고 요약과 대조하니 결과 기준은 같다. 그래도 거부되면 그 조합은
"갱신 보류"(held)로 두고 결과를 쓰지 않는다. ⑥ 은 결과가 없는 조합을 건너뛰어 9월 게시본이
그대로 남는다. 보류는 멈추는 경우가 아니다 — 다른 조합은 계속 만든다.

토큰 한도는 REFRESH_TOKEN_BUDGET_LEFT(실행기가 남은 한도를 넘겨줄 때)를 먼저 쓰고, 없으면
--budget-tokens(기본 200,000 = 전체 30만 − ③ 한도 10만)를 쓴다.

    python pipeline/experiments/refresh_loop/scripts/regenerate_proposals.py \\
        --loop-dir data/research/refresh_loop/dev --collect-run dev-c --count-only
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EXPERIMENTS = PROJECT_ROOT / "pipeline" / "experiments"
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))
sys.path.insert(0, str(EXPERIMENTS / "c_an_generation"))
sys.path.insert(0, str(EXPERIMENTS / "tech_blog_engineering_focus_29" / "scripts"))

from career_compass_pipeline.c_an_input import build_input_packs  # noqa: E402
from career_compass_pipeline.proposal_validator import build_corpus_index, is_quote_grounded  # noqa: E402
from export_prompts import (  # noqa: E402
    OUTPUT_FORMAT_SPEC,
    SYSTEM_PROMPT,
    _looks_corrupted,
    _pack_payload,
    load_content_cache,
)
from import_manual_focus_responses import NO_CONTENT_MARKERS  # noqa: E402
from import_responses import (  # noqa: E402
    MAX_DEEPEN_SUGGESTIONS,
    MAX_NEW_SUGGESTIONS,
    MIN_DEEPEN_SUGGESTIONS,
    MIN_NEW_SUGGESTIONS,
    GeneratorOutput,
    _count_problems,
    _evidence_outside_area,
    _experience_problems,
    _unknown_ids,
)
from pydantic import ValidationError  # noqa: E402

# #274 합의: 제안은 Sonnet 5.5. 9월 생성기의 claude-sonnet-5 는 쓰지 않는다.
MODEL_NAME = "claude-sonnet-5-5"
MAX_OUTPUT_TOKENS = 16_000
DEFAULT_BUDGET_TOKENS = 200_000
# 갱신(incremental)에서 새 글 몫으로 더하는 제안 수 — 새 글 1 ~ 2건이 페이지를 통째로 바꾸지 않게
MAX_ADDED_FOR_NEW = 2
RUNS_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"
WORK_DIR = PROJECT_ROOT / "data" / "work" / "refresh_loop"
PUBLISHED_INDEX = PROJECT_ROOT / "data" / "published" / "index.json"

EXIT_NO_CONTENT = 2
EXIT_BUDGET = 3
EXIT_INVALID = 4


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def system_text() -> str:
    """조합마다 같은 앞부분 — build_prompt_text() 의 형식 안내 · SYSTEM 규칙과 같은 글자."""
    return "\n".join(
        [
            "다음 SYSTEM 규칙에 따라 프로젝트 방향 제안을 작성하세요.",
            "",
            "출력은 다른 설명 없이 JSON 객체 하나만, 코드블록(```) 없이 "
            "다음 형식 그대로 출력하세요:",
            OUTPUT_FORMAT_SPEC,
            "",
            "company/job은 DATA의 company/job 값을 그대로 돌려주세요.",
            "",
            "=== SYSTEM ===",
            SYSTEM_PROMPT.strip(),
        ]
    )


def summary_only(payload: dict) -> dict:
    """근거 본문(content)을 뺀 DATA — 사용 정책 거부 뒤 다시 부를 때. 요약 · 제목은 그대로."""
    return {
        **payload,
        "areas": [
            {**area, "evidence": [{k: v for k, v in ev.items() if k != "content"} for ev in area["evidence"]]}
            for area in payload["areas"]
        ],
    }


def user_text(pack: dict, payload: dict, refresh: str = "") -> str:
    """조합마다 다른 부분 — build_prompt_text() 의 머리 · DATA 와 같은 글자. 갱신이면 지시를 DATA 앞에."""
    return "\n".join(
        [
            "아래는 한 회사·한 직무에 걸린 엔지니어링 영역(Area) 여러 개입니다.",
            f"회사: {pack['company_name']}",
            f"직무: {pack['job_name']}",
            "",
            *([refresh] if refresh else []),
            "=== DATA ===",
            json.dumps(payload, ensure_ascii=False, indent=2),
        ]
    )


def new_article_content(collect_run: str) -> dict[str, str]:
    """증분 수집 레코드의 본문 — 9월 캐시(load_content_cache)에 없는 새 글용."""
    path = RUNS_DIR / collect_run / "articles.json"
    if not path.exists():
        return {}
    content = {}
    for record in load_json(path):
        text = record.get("content")
        if text and record.get("article_id") and not _looks_corrupted(text):
            content[record["article_id"]] = text
    return content


def parse_response(text: str) -> dict:
    """JSON 객체 하나. 코드블록으로 감싸 오면 벗긴다."""
    text = text.strip()
    fenced = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, re.DOTALL)
    if fenced:
        text = fenced.group(1)
    return json.loads(text)


def check_response(raw: dict, pack: dict, payload: dict) -> tuple[GeneratorOutput | None, str | None, list[str]]:
    """import_responses.py 의 확인을 같은 순서로 — 통과하면 (결과, None, 경고)."""
    try:
        result = GeneratorOutput.model_validate(raw)
    except ValidationError as e:
        return None, f"형식이 안 맞음: {e.errors()[:1]}", []
    if result.company.slug != pack["company_slug"] or result.job.slug != pack["job_slug"]:
        return None, f"company/job 이 다름: {result.company.slug}/{result.job.slug}", []

    article_ids = {e["article_id"] for a in payload["areas"] for e in a["evidence"]}
    area_ids = {a["id"] for a in payload["areas"]}
    area_article_ids = {a["id"]: [e["article_id"] for e in a["evidence"]] for a in payload["areas"]}
    experience_ids = [i["id"] for i in payload["experience_items"]]

    reason = _unknown_ids(result.suggestions, article_ids, area_ids) or _evidence_outside_area(
        result.suggestions, area_article_ids
    )
    if reason:
        return None, reason, []
    reason, count_warnings = _count_problems(result.suggestions)
    if reason:
        return None, reason, []
    reason, exp_warnings = _experience_problems(result.suggestions, experience_ids)
    if reason:
        return None, reason, []
    return result, None, count_warnings + exp_warnings


def to_output(result: GeneratorOutput) -> dict:
    """import_responses.py 가 c_an_outputs 에 쓰는 것과 같은 모양."""
    return {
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


def published_before(slug: str, job: str, ref: str) -> dict | None:
    """루프 전 게시본 — ``ref`` 커밋의 것. ⑥ 이 이미 쓴 뒤 ``--from regenerate`` 로 다시 돌려도 같은 것을 본다."""
    path = f"data/published/{slug}/{job}.json"
    shown = subprocess.run(["git", "-C", str(PROJECT_ROOT), "show", f"{ref}:{path}"], capture_output=True, text=True)
    if shown.returncode == 0:
        return json.loads(shown.stdout)
    local = PROJECT_ROOT / path
    return load_json(local) if local.exists() else None


def plan_refresh(before: dict, payload: dict) -> dict:
    """게시된 제안을 남길 것 · 인용만 줄일 것 · 뺄 것으로 나누고, 새로 쓸 자리를 센다.

    남은 근거는 ``payload`` (④ · ⑦ 이 고친 영역 파일 → 직무로 거른 글)가 기준이다. 제안의 인용 중
    그 영역에 남은 글만 살리고, 하나도 안 남으면 뺀다 — 9월 변환기(proposal_validator)가
    근거 0개가 된 제안을 지우는 것과 같은 규칙이다. 인용만 줄면 제목 · steps 가 그대로라 id 도 같다.

    새 근거는 게시본 근거 목록에 없던 글이다(수집 기록 없이도 센다).
    """
    area_articles = {a["id"]: {e["article_id"] for e in a["evidence"]} for a in payload["areas"]}
    before_ids = {e["id"].removeprefix("ev-") for e in before.get("evidence", [])}
    titles = {e["id"]: e.get("title", e["id"]) for e in before.get("evidence", [])}
    new_by_area = {aid: sorted(ids - before_ids) for aid, ids in area_articles.items() if ids - before_ids}

    kept = {"new": [], "deepen": []}
    removed = {"new": [], "deepen": []}
    trimmed = []
    for kind in ("new", "deepen"):
        for s in before.get("suggestions", {}).get(kind, []):
            allowed = area_articles.get(s["domainId"].removeprefix("dom-"), set())
            remaining = [e for e in s["evidenceIds"] if e.removeprefix("ev-") in allowed]
            if not remaining:
                removed[kind].append(s)
                continue
            if len(remaining) < len(s["evidenceIds"]):
                trimmed.append(s["id"])
            kept[kind].append({**s, "evidenceIds": remaining})

    new_count = sum(len(v) for v in new_by_area.values())
    add_slots = min(MAX_ADDED_FOR_NEW, new_count)
    replace = {kind: len(removed[kind]) for kind in ("new", "deepen")}
    caps = {
        "new": MAX_NEW_SUGGESTIONS - len(kept["new"]),
        "deepen": MAX_DEEPEN_SUGGESTIONS - len(kept["deepen"]),
    }
    touched = set(new_by_area) | {s["domainId"].removeprefix("dom-") for k in removed for s in removed[k]}
    return {
        "kept": kept,
        "removed": removed,
        "trimmed": trimmed,
        "new_by_area": new_by_area,
        "add_slots": add_slots,
        "replace": replace,
        "caps": caps,
        "touched": sorted(a for a in touched if a in area_articles),
        "titles": titles,
    }


def restrict_payload(payload: dict, area_ids: list[str]) -> dict:
    """새로 쓸 자리가 있는 영역만 싣는다 — 새 근거가 붙은 영역 · 뺀 제안이 있던 영역."""
    return {**payload, "areas": [a for a in payload["areas"] if a["id"] in area_ids]}


def _suggestion_line(kind: str, s: dict, titles: dict[str, str] | None = None) -> str:
    """EXISTING · REMOVED 한 줄. ``titles`` 를 주면 바꿀 후보로 비교할 수 있게 body · 근거 글 제목도 싣는다."""
    head = s["title"] if kind == "new" else f"{s['from']} → {s['to']}"
    line = f"- {s['id']} [{kind} · {s['domainId'].removeprefix('dom-')}] {head}"
    if titles is not None:
        cited = ", ".join(titles.get(e, e) for e in s["evidenceIds"])
        line += f"\n  body: {s.get('body', '')}\n  근거: {cited}"
    return line


def refresh_text(plan: dict) -> str:
    """갱신 지시 — DATA 앞에 둔다. SYSTEM 의 개수(신규 2~6 · 심화 3~6)는 페이지 전체 기준이라 여기서 바꾼다.

    페이지가 상한(6)에 차 있으면 새 글 제안은 **같은 영역 · 같은 종류의 기존 카드보다 나을 때만**
    그 카드와 바꾼다(replaces). 상한은 화면이 2열이라 읽기 위해 둔 것이고(analysis_validation),
    자리만을 이유로 맞는 카드를 빼지 않으려는 것이다. 낫지 않으면 내지 않고, 새 글은 근거 목록에만 붙는다.
    """
    touched = set(plan["touched"])
    new_articles = [f"- {aid}: {ids}" for aid, ids in sorted(plan["new_by_area"].items())]
    existing = [
        _suggestion_line(k, s, plan["titles"] if s["domainId"].removeprefix("dom-") in touched else None)
        for k in ("new", "deepen")
        for s in plan["kept"][k]
    ]
    removed = [_suggestion_line(k, s) for k in ("new", "deepen") for s in plan["removed"][k]]
    room = plan["caps"]
    lines = [
        "=== 이번 작업 — 갱신 ===",
        "이 회사·직무 페이지에는 이미 게시된 제안(EXISTING)이 있고, 그대로 둡니다. "
        "EXISTING 을 다시 쓰지 말고 **더할 제안만** 위 형식으로 내세요. "
        "개수는 SYSTEM 의 '2~6개 · 3~6개' 가 아니라 아래를 따르세요.",
        "",
        f"페이지에 남은 자리: 신규 {room['new']}개 · 심화 {room['deepen']}개 (한 페이지 상한은 각 6개 — 화면이 2열이라 읽기 위해 둔 수입니다).",
        "",
    ]
    if plan["add_slots"]:
        lines += [
            f"1. 새 글을 근거로 한 제안: 최대 {plan['add_slots']}개 (신규 · 심화 어느 쪽이든). "
            "evidence 에 NEW_ARTICLES 의 글을 하나 이상 넣으세요. 새 글이 EXISTING 과 같은 이야기라면 내지 마세요.",
            "   그 종류에 남은 자리가 없으면, **같은 domainId · 같은 종류의 EXISTING 카드보다 분명히 나을 때만** "
            '그 제안에 "replaces": "<EXISTING id>", "replaceReason": "<왜 더 나은지 한 문장>" 을 붙여 한 장을 바꾸세요. '
            "낫다는 것은 같은 결과물을 더 구체적으로 다루거나, 기존 카드가 영역 라벨에서 벗어나거나 규칙을 덜 지키는 경우입니다. "
            "자리가 없다는 것만으로는 바꾸지 마세요 — 낫지 않으면 내지 마세요. 새 글은 근거 목록에 그대로 붙습니다.",
            "   남은 자리가 있으면 replaces 를 쓰지 마세요.",
        ]
    if plan["replace"]["new"] or plan["replace"]["deepen"]:
        lines += [
            f"2. 빠진 제안(REMOVED) 자리: 신규 최대 {plan['replace']['new']}개 · 심화 최대 {plan['replace']['deepen']}개. "
            "REMOVED 는 근거 글이 12개월을 넘어 빠진 제안입니다. 같은 결과물을 남은 근거로 억지로 다시 세우지 말고, "
            "DATA 에 남은 글로 설 수 있는 제안만 내세요.",
        ]
    if plan["add_slots"]:
        lines += [
            "3. 인용 보태기: 새 글이 같은 domainId 의 EXISTING 카드를 **그대로 뒷받침**하면, 카드는 고치지 말고 "
            'JSON 최상위에 "citeMore": [{"id": "<EXISTING id>", "article_id": "<NEW_ARTICLES 의 글>", '
            '"quote": "<그 글의 engineering_focus 에 실제로 있는 구절>"}] 로 근거만 보태세요. '
            "카드 하나에 새 글 하나까지입니다. 새 카드를 더하거나 바꾸는 것보다 이쪽이 맞으면 이쪽을 고르세요. "
            "뒷받침하지 않는 카드에 억지로 붙이지 마세요.",
        ]
    lines += [
        "- EXISTING 과 같은 결과물을 가리키지 마세요(규칙 5).",
        "- 더할 것이 없으면 빈 배열로 내세요. 억지로 만들지 마세요(규칙 4).",
        "",
        "NEW_ARTICLES (영역 id: 새 글 article_id)",
        *(new_articles or ["- 없음"]),
        "",
        "EXISTING (그대로 남는 제안 — 바꿀 수 있는 영역의 카드는 body · 근거도 싣습니다)",
        *(existing or ["- 없음"]),
        "",
        "REMOVED (빠진 제안)",
        *(removed or ["- 없음"]),
        "",
    ]
    return "\n".join(lines)


def take_swaps(raw: dict) -> dict[str, list[dict | None]]:
    """응답에서 replaces · replaceReason 을 꺼낸다(GeneratorOutput 은 모르는 필드를 버린다). 순서는 제안 순서."""
    swaps: dict[str, list[dict | None]] = {}
    for kind in ("new", "deepen"):
        swaps[kind] = [
            {"replaces": d["replaces"], "reason": (d.get("replaceReason") or "").strip()} if d.get("replaces") else None
            for d in ((raw.get("suggestions") or {}).get(kind) or [])
        ]
    return swaps


def check_additions(result: GeneratorOutput, plan: dict, swaps: dict) -> str | None:
    """더한 제안이 갱신 지시를 지켰는지 — 자리 · 새 글 인용 · 바꾸기 조건."""
    new_articles = new_ids_in(plan)
    kept_by_id = {s["id"]: (k, s) for k in ("new", "deepen") for s in plan["kept"][k]}
    targets: set[str] = set()
    cites_new = plain = 0
    for kind, drafts in (("new", result.suggestions.new), ("deepen", result.suggestions.deepen)):
        added = swapped = 0
        for draft, swap in zip(drafts, swaps[kind]):
            citing = bool({e.article_id for e in draft.evidence} & new_articles)
            cites_new += citing
            plain += not citing
            if not swap:
                added += 1
                continue
            target = kept_by_id.get(swap["replaces"])
            if not target:
                return f"replaces 가 EXISTING 에 없는 id: {swap['replaces']}"
            if target[0] != kind or target[1]["domainId"].removeprefix("dom-") != draft.domainId:
                return f"replaces {swap['replaces']} — 같은 종류 · 같은 영역 카드만 바꿀 수 있음"
            if not citing:
                return f"replaces {swap['replaces']} — 새 글을 인용한 제안만 기존 카드를 바꿀 수 있음"
            if not swap["reason"]:
                return f"replaces {swap['replaces']} — replaceReason 이 비어 있음"
            if swap["replaces"] in targets:
                return f"replaces {swap['replaces']} — 같은 카드를 두 번 바꿈"
            if plan["caps"][kind] > 0:
                return f"{kind} 자리가 {plan['caps'][kind]}개 남았는데 replaces 를 씀"
            targets.add(swap["replaces"])
            swapped += 1
        if added > plan["caps"][kind]:
            return f"{kind} 더한 제안 {added}개 — 남은 자리 {plan['caps'][kind]}개"
    allowed = plan["add_slots"] + plan["replace"]["new"] + plan["replace"]["deepen"]
    if cites_new + plain > allowed:
        return f"더한 제안 {cites_new + plain}개 — 자리 {allowed}개"
    # 새 글을 인용하지 않은 제안은 빠진 자리만 채울 수 있다. 새 글 자리를 다 안 써도 된다(규칙 4)
    if plain > plan["replace"]["new"] + plan["replace"]["deepen"]:
        return f"새 글을 인용하지 않은 제안 {plain}개 — 빠진 자리 {plan['replace']['new'] + plan['replace']['deepen']}개"
    return None


def apply_cite_more(plan: dict, raw: dict, payload: dict) -> tuple[list[dict], list[str]]:
    """인용 보태기 — 새 글을 같은 영역의 남긴 카드 근거에 더한다. 카드 글은 그대로라 id 도 같다.

    quote 는 9월 변환기와 같은 대조(proposal_validator, engineering_focus 겹침)를 거친다. 조건을 못
    지킨 항목은 그 항목만 버리고 경고로 남긴다 — 변환기가 대조를 못 넘은 근거만 지우는 것과 같다.
    """
    new_by_area = plan["new_by_area"]
    corpus = build_corpus_index([e for a in payload["areas"] for e in a["evidence"]])
    cards = {s["id"]: s for k in ("new", "deepen") for s in plan["kept"][k]}
    added, warnings, used = [], [], set()
    for item in raw.get("citeMore") or []:
        card = cards.get(item.get("id"))
        aid = item.get("article_id", "")
        if not card:
            warnings.append(f"citeMore: EXISTING 에 없는 id {item.get('id')}")
            continue
        area = card["domainId"].removeprefix("dom-")
        if aid not in new_by_area.get(area, []):
            warnings.append(f"citeMore: {card['id']} ← {aid} 는 같은 영역의 새 글이 아님")
            continue
        if card["id"] in used:
            warnings.append(f"citeMore: {card['id']} 에 새 글을 두 번 보탬")
            continue
        if not is_quote_grounded(item.get("quote", ""), aid, corpus):
            warnings.append(f"citeMore: {card['id']} ← {aid} quote 가 engineering_focus 와 안 맞음")
            continue
        card["evidenceIds"] = [*card["evidenceIds"], f"ev-{aid}"]
        used.add(card["id"])
        added.append(
            {"id": card["id"], "card": card.get("title") or f"{card['from']} → {card['to']}", "article_id": aid}
        )
    return added, warnings


def apply_swaps(plan: dict, output: dict, swaps: dict) -> list[dict]:
    """바꾼 카드를 남길 목록에서 빼고, 무엇을 왜 바꿨는지 돌려준다."""
    replaced = []
    for kind in ("new", "deepen"):
        for draft, swap in zip(output["suggestions"][kind], swaps[kind]):
            if not swap:
                continue
            old = next(s for s in plan["kept"][kind] if s["id"] == swap["replaces"])
            replaced.append(
                {
                    "kind": kind,
                    "replaced_id": old["id"],
                    "replaced": old["title"] if kind == "new" else f"{old['from']} → {old['to']}",
                    "by": draft["title"] if kind == "new" else f"{draft['from']} → {draft['to']}",
                    "reason": swap["reason"],
                }
            )
    gone = {r["replaced_id"] for r in replaced}
    plan["kept"] = {k: [s for s in v if s["id"] not in gone] for k, v in plan["kept"].items()}
    return replaced



def new_ids_in(plan: dict) -> set[str]:
    return {i for ids in plan["new_by_area"].values() for i in ids}


def refresh_record(plan: dict, output: dict | None, new_articles: set[str]) -> dict:
    """갱신 결과 숫자 — 발표의 "그대로 남은 제안 수" 를 여기서 센다."""
    added = [s for k in ("new", "deepen") for s in ((output or {}).get("suggestions") or {}).get(k, [])]
    return {
        "kept": sum(len(v) for v in plan["kept"].values()),
        "trimmed": len(plan["trimmed"]),
        "removed": sum(len(v) for v in plan["removed"].values()),
        "added_new": len(((output or {}).get("suggestions") or {}).get("new", [])),
        "added_deepen": len(((output or {}).get("suggestions") or {}).get("deepen", [])),
        "added_citing_new": sum(1 for s in added if {e["article_id"] for e in s["evidence"]} & new_articles),
    }


def merged_count_warnings(plan: dict, output: dict) -> list[str]:
    n_new = len(plan["kept"]["new"]) + len(output["suggestions"]["new"])
    n_deepen = len(plan["kept"]["deepen"]) + len(output["suggestions"]["deepen"])
    warnings = []
    if n_new < MIN_NEW_SUGGESTIONS:
        warnings.append(f"신규 {n_new}개 < 하한 {MIN_NEW_SUGGESTIONS}개 (남김 + 더함)")
    if n_deepen < MIN_DEEPEN_SUGGESTIONS:
        warnings.append(f"심화 {n_deepen}개 < 하한 {MIN_DEEPEN_SUGGESTIONS}개 (남김 + 더함)")
    return warnings


def no_content_evidence(payload: dict) -> list[str]:
    return [
        e["article_id"]
        for a in payload["areas"]
        for e in a["evidence"]
        if any(marker in (e.get("engineering_focus") or "") for marker in NO_CONTENT_MARKERS)
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--loop-dir", default=os.getenv("REFRESH_LOOP_DIR"), help="affected.json 이 있는 폴더")
    parser.add_argument("--collect-run", default=os.getenv("REFRESH_COLLECT_RUN"), help="새 글 본문을 읽을 수집 실행 ID")
    parser.add_argument("--budget-tokens", type=int, default=DEFAULT_BUDGET_TOKENS)
    parser.add_argument("--count-only", action="store_true", help="부르지 않고 입력 토큰만 센다 (무료)")
    parser.add_argument(
        "--mode",
        choices=("incremental", "full"),
        default="full",
        help="incremental: 게시된 제안을 남기고 빠진 자리 · 새 글 몫만 더한다. full: 조합을 처음부터 다시 쓴다(기본 — 실제 API 로 견줘 본 뒤 incremental 로 바꾼다)",
    )
    parser.add_argument("--before-ref", default="HEAD", help="루프 전 게시본을 읽을 커밋 (기본 HEAD)")
    args = parser.parse_args()
    if not args.loop_dir:
        sys.exit("--loop-dir 또는 REFRESH_LOOP_DIR 가 필요합니다")

    loop_dir = PROJECT_ROOT / args.loop_dir
    loop_id = loop_dir.name
    work_dir = WORK_DIR / loop_id
    budget = int(os.getenv("REFRESH_TOKEN_BUDGET_LEFT") or args.budget_tokens)

    affected = load_json(loop_dir / "affected.json")
    slug_by_name = {c["name"]: c["slug"] for c in load_json(PUBLISHED_INDEX)["companies"]}
    targets = {(slug_by_name.get(a["company"], a["company"]), a["role"]) for a in affected}

    packs = [
        p
        for p in build_input_packs(PROJECT_ROOT)["packs"]
        if (p["company_slug"], p["job_slug"]) in targets and p["areas"]
    ]
    missing = targets - {(p["company_slug"], p["job_slug"]) for p in packs}
    if missing:
        print(f"게시 조합이 아니거나 영역 근거가 없어 건너뜀: {sorted(missing)}")

    content = load_content_cache()
    fresh = new_article_content(args.collect_run) if args.collect_run else {}
    content.update({k: v for k, v in fresh.items() if k not in content})
    print(f"대상 {len(packs)}조합 · 본문 캐시 {len(content)}건(새 글 본문 {len(fresh)}건 포함) · 한도 {budget:,} 토큰")

    from anthropic import Anthropic

    client = Anthropic()
    system = [{"type": "text", "text": system_text(), "cache_control": {"type": "ephemeral"}}]
    usage = {"input": 0, "output": 0, "cache_read": 0, "cache_write": 0}
    counts = {
        "affected": len(targets), "combos": len(packs), "generated": 0, "new": 0, "deepen": 0,
        "new_article_evidence": 0, "summary_only": 0, "held": 0,
        "kept": 0, "trimmed": 0, "removed": 0, "replaced": 0, "cited_more": 0, "no_call": 0,
    }
    # 건너뛴 조합도 적는다 — ⑥ 이 "보류" 와 가르려고 읽는다(빈 조합은 12개월 지난 근거가 게시본에 남는다)
    per_combo = [{"combo": f"{slug}/{job}", "skipped": "no_area_evidence"} for slug, job in sorted(missing)]
    new_ids = set(fresh)
    status = 0

    for pack in packs:
        label = f"{pack['company_slug']}/{pack['job_slug']}"
        payload = _pack_payload(pack, content)
        blocked = no_content_evidence(payload)
        if blocked:
            print(f"[{label}] 근거 요약에 '기술 내용 없음' 표시 {len(blocked)}건 — ③ 거르기를 확인하세요: {blocked}")
            status = EXIT_NO_CONTENT
            break

        # 갱신 — 게시된 제안을 남기고, 새로 쓸 자리가 있는 영역만 싣는다
        plan, refresh = None, ""
        before = published_before(pack["company_slug"], pack["job_slug"], args.before_ref) if args.mode == "incremental" else None
        if before:
            plan = plan_refresh(before, payload)
            n_kept = sum(len(v) for v in plan["kept"].values())
            n_removed = sum(len(v) for v in plan["removed"].values())
            print(
                f"[{label}] 갱신 — 남김 {n_kept}(인용만 줄임 {len(plan['trimmed'])}) · 뺌 {n_removed} · "
                f"새 글 {sum(len(v) for v in plan['new_by_area'].values())}건 → 더할 자리 새 글 {plan['add_slots']} · 빠진 자리 {n_removed}"
            )
            counts["kept"] += n_kept
            counts["trimmed"] += len(plan["trimmed"])
            counts["removed"] += n_removed
            if not plan["touched"]:
                output = {
                    "company": payload["company"],
                    "job": payload["job"],
                    "suggestions": {"new": [], "deepen": []},
                    "kept": plan["kept"],
                    "refresh": refresh_record(plan, None, set()),
                }
                save_json(work_dir / "c_an_outputs" / pack["company_slug"] / f"{pack['job_slug']}.json", output)
                counts["generated"] += 1
                counts["no_call"] += 1
                per_combo.append({"combo": label, **output["refresh"], "no_call": True})
                print(f"[{label}] 새로 쓸 자리가 없어 부르지 않습니다 — 게시된 제안을 그대로 둡니다")
                continue
            payload = restrict_payload(payload, plan["touched"])
            refresh = refresh_text(plan)

        messages = [{"role": "user", "content": user_text(pack, payload, refresh)}]
        input_tokens = client.messages.count_tokens(model=MODEL_NAME, system=system, messages=messages).input_tokens
        evidence_ids = {e["article_id"] for a in payload["areas"] for e in a["evidence"]}
        print(f"[{label}] 영역 {len(payload['areas'])} · 근거 {len(evidence_ids)}(새 글 {len(evidence_ids & new_ids)}) · 입력 {input_tokens:,} 토큰")
        if args.count_only:
            per_combo.append({"combo": label, "input_tokens": input_tokens})
            continue

        result, reason, warnings = None, None, []
        current, refused, last_refused, attempt = payload, None, False, 0
        swaps: dict = {"new": [], "deepen": []}
        while attempt < 2:
            attempt += 1
            spent = usage["input"] + usage["output"] + usage["cache_read"] + usage["cache_write"]
            if spent + input_tokens + MAX_OUTPUT_TOKENS > budget:
                print(f"[{label}] 토큰 한도 {budget:,} — 지금까지 {spent:,}, 이번 최대 {input_tokens + MAX_OUTPUT_TOKENS:,}. 멈춥니다")
                status = EXIT_BUDGET
                break
            with client.messages.stream(
                model=MODEL_NAME, max_tokens=MAX_OUTPUT_TOKENS, system=system, messages=messages
            ) as stream:
                message = stream.get_final_message()
            u = message.usage
            usage["input"] += u.input_tokens
            usage["output"] += u.output_tokens
            usage["cache_read"] += u.cache_read_input_tokens or 0
            usage["cache_write"] += u.cache_creation_input_tokens or 0
            text = "".join(block.text for block in message.content if block.type == "text")
            tag = f"summary.{attempt}" if current is not payload else str(attempt)
            save_json(
                work_dir / "responses" / f"{pack['company_slug']}__{pack['job_slug']}.{tag}.json",
                {"text": text, "stop_reason": message.stop_reason},
            )
            last_refused = message.stop_reason == "refusal"
            if last_refused:
                details = getattr(message, "stop_details", None)
                refused = getattr(details, "category", None) or "unknown"
                if current is not payload:
                    reason = f"사용 정책 거부({refused}) — 요약만 실어도 거부"
                    break
                print(f"[{label}] 사용 정책 거부({refused}) — 근거 본문을 빼고 요약만 실어 다시 부릅니다")
                current = summary_only(payload)
                messages = [{"role": "user", "content": user_text(pack, current, refresh)}]
                input_tokens = client.messages.count_tokens(model=MODEL_NAME, system=system, messages=messages).input_tokens
                attempt -= 1  # 거부는 형식 재시도 횟수에 넣지 않는다 — 요약만 실은 쪽으로 한 번 더(형식 재시도 포함)
                continue
            try:
                raw = parse_response(text)
            except json.JSONDecodeError as e:
                reason = f"JSON 파싱 실패: {e}"
            else:
                swaps = take_swaps(raw)
                result, reason, warnings = check_response(raw, pack, current)
                if result and plan:
                    # 개수 하한은 더한 것만이 아니라 남긴 것과 합쳐 본다
                    warnings = [w for w in warnings if "하한" not in w]
                    reason = check_additions(result, plan, swaps)
                    if reason:
                        result = None
            if result:
                break
            print(f"[{label}] {attempt}번째 응답이 검증을 못 넘음 — {reason}")
        if status == EXIT_BUDGET:
            break
        # 보류는 마지막 응답까지 거부였을 때만이다. 요약만 실은 뒤 형식 오류로 끝나면 형식 오류(4)다
        if not result and last_refused and current is not payload:
            counts["held"] += 1
            per_combo.append({"combo": label, "held": f"refusal:{refused}", "error": reason})
            print(f"[{label}] 갱신 보류 — {reason}. 결과를 쓰지 않아 ⑥ 이 지금 게시본을 그대로 둡니다")
            continue
        if not result:
            status = EXIT_INVALID
            per_combo.append({"combo": label, "error": reason})
            continue

        output = to_output(result)
        if plan:
            replaced = apply_swaps(plan, output, swaps)
            cited_more, cite_warnings = apply_cite_more(plan, raw, current)
            warnings += cite_warnings
            output["kept"] = plan["kept"]
            output["refresh"] = {
                **refresh_record(plan, output, new_ids_in(plan)),
                "replaced": replaced,
                "cited_more": cited_more,
            }
            counts["cited_more"] += len(cited_more)
            for c in cited_more:
                print(f"[{label}] 인용 보탬 {c['card']} ← {c['article_id']}")
            counts["replaced"] += len(replaced)
            counts["kept"] -= len(replaced)
            for r in replaced:
                print(f"[{label}] 바꿈({r['kind']}) {r['replaced']} → {r['by']} — {r['reason']}")
            warnings += merged_count_warnings(plan, output)
        save_json(work_dir / "c_an_outputs" / pack["company_slug"] / f"{pack['job_slug']}.json", output)
        cited = {e["article_id"] for kind in ("new", "deepen") for s in output["suggestions"][kind] for e in s["evidence"]}
        if plan:
            new_ids = new_ids | new_ids_in(plan)  # 수집 기록이 없어도 게시본에 없던 근거를 새 글로 센다
        counts["generated"] += 1
        counts["new"] += len(output["suggestions"]["new"])
        counts["deepen"] += len(output["suggestions"]["deepen"])
        counts["new_article_evidence"] += len(cited & new_ids)
        if current is not payload:
            counts["summary_only"] += 1
        per_combo.append(
            {
                "combo": label,
                "summary_only": current is not payload,
                "new": len(output["suggestions"]["new"]),
                "deepen": len(output["suggestions"]["deepen"]),
                "cited_new_articles": sorted(cited & new_ids),
                "warnings": warnings,
                **(output.get("refresh") or {}),
            }
        )
        print(f"[{label}] 신규 {len(output['suggestions']['new'])} · 심화 {len(output['suggestions']['deepen'])} · 새 글 인용 {len(cited & new_ids)}건" + (f" · 경고 {warnings}" if warnings else ""))

    save_json(work_dir / "regenerate_summary.json", {"model": MODEL_NAME, "usage": usage, "combos": per_combo})
    print(f"토큰: 입력 {usage['input']:,} · 출력 {usage['output']:,} · 캐시 읽기 {usage['cache_read']:,} · 캐시 쓰기 {usage['cache_write']:,}")

    step_report = os.getenv("REFRESH_STEP_REPORT")
    if step_report:
        save_json(
            Path(step_report),
            {
                "counts": counts,
                "tokens": usage,
                "human_touches": 0,
                "note": f"{MODEL_NAME} · " + ("입력 토큰만 셈" if args.count_only else f"{counts['generated']}/{len(packs)}조합 생성"),
            },
        )
    return status


if __name__ == "__main__":
    raise SystemExit(main())
