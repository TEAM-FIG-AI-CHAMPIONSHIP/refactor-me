"""⑤ 영향받은 조합만 제안을 다시 만든다 — C안 프롬프트를 API 로 (#274 C).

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
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EXPERIMENTS = PROJECT_ROOT / "pipeline" / "experiments"
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))
sys.path.insert(0, str(EXPERIMENTS / "c_an_generation"))
sys.path.insert(0, str(EXPERIMENTS / "tech_blog_engineering_focus_29" / "scripts"))

from career_compass_pipeline.c_an_input import build_input_packs  # noqa: E402
from export_prompts import (  # noqa: E402
    OUTPUT_FORMAT_SPEC,
    SYSTEM_PROMPT,
    _looks_corrupted,
    _pack_payload,
    load_content_cache,
)
from import_manual_focus_responses import NO_CONTENT_MARKERS  # noqa: E402
from import_responses import (  # noqa: E402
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


def user_text(pack: dict, payload: dict) -> str:
    """조합마다 다른 부분 — build_prompt_text() 의 머리 · DATA 와 같은 글자."""
    return "\n".join(
        [
            "아래는 한 회사·한 직무에 걸린 엔지니어링 영역(Area) 여러 개입니다.",
            f"회사: {pack['company_name']}",
            f"직무: {pack['job_name']}",
            "",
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

        messages = [{"role": "user", "content": user_text(pack, payload)}]
        input_tokens = client.messages.count_tokens(model=MODEL_NAME, system=system, messages=messages).input_tokens
        evidence_ids = {e["article_id"] for a in payload["areas"] for e in a["evidence"]}
        print(f"[{label}] 영역 {len(payload['areas'])} · 근거 {len(evidence_ids)}(새 글 {len(evidence_ids & new_ids)}) · 입력 {input_tokens:,} 토큰")
        if args.count_only:
            per_combo.append({"combo": label, "input_tokens": input_tokens})
            continue

        result, reason, warnings = None, None, []
        current, refused, last_refused, attempt = payload, None, False, 0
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
                messages = [{"role": "user", "content": user_text(pack, current)}]
                input_tokens = client.messages.count_tokens(model=MODEL_NAME, system=system, messages=messages).input_tokens
                attempt -= 1  # 거부는 형식 재시도 횟수에 넣지 않는다 — 요약만 실은 쪽으로 한 번 더(형식 재시도 포함)
                continue
            try:
                raw = parse_response(text)
            except json.JSONDecodeError as e:
                reason = f"JSON 파싱 실패: {e}"
            else:
                result, reason, warnings = check_response(raw, pack, current)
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
        save_json(work_dir / "c_an_outputs" / pack["company_slug"] / f"{pack['job_slug']}.json", output)
        cited = {e["article_id"] for kind in ("new", "deepen") for s in output["suggestions"][kind] for e in s["evidence"]}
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
            }
        )
        print(f"[{label}] 신규 {counts['new']} · 심화 {counts['deepen']} · 새 글 인용 {len(cited & new_ids)}건" + (f" · 경고 {warnings}" if warnings else ""))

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
