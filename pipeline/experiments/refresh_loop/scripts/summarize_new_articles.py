"""③ 새 글 요약 — 증분 수집 레코드를 engineering_focus로 줄인다 (#274 B).

입력: data/work/incremental_collect/runs/<run_id>/articles.json
(validation.status == "pass"인 레코드만 대상 — 검증 "멀쩡함"과 별개로,
기술 글인지는 여기서 LLM 호출에 얹어 같이 본다. 본문을 두 번 보내지
않기 위해서다, #274 meteorqz6 리뷰).

기존 extract_engineering_focus.py(_29)와 시스템 프롬프트·API 호출
구조(FocusResult/FocusBatch)는 그대로 가져온다 — census 파일
의존(CENSUS_CLASSIFIED_FILE 등)과 9월 회사별 제외 패턴은 증분 수집
레코드와 안 맞아서 떼어내고, "기술 내용 없음" 판정만 새로 더했다.

비기술 글은 `engineering_focus`가 아니라 `engineering` 필드로 따로
표시한다 — `validation`(상태별 집계)과 섞으면 #240 공식 숫자("검증
실패 0")·number_table.py의 통과 비율이 오염된다(ehlung 리뷰, #274).
표시 문구는 기존 NO_CONTENT_MARKERS(import_manual_focus_responses.py)
그대로 재사용한다 — 한 글자라도 다르면 안 걸러진다.

steps.json(run_refresh_loop.py)의 ③ 칸이 부르는 명령이다 — {collect_run}·
{company}·{loop_dir}는 orchestrator가 채우고, REFRESH_STEP_REPORT가
가리키는 경로에 건수·토큰을 남긴다.

사용법(직접 돌릴 때):
  export ANTHROPIC_API_KEY=...
  python pipeline/experiments/refresh_loop/scripts/summarize_new_articles.py \
      --collect-run final-1010 --company "kt cloud" --loop-dir data/research/refresh_loop/dev \
      --budget-tokens 100000
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
from pathlib import Path

from anthropic import Anthropic
from pydantic import BaseModel

PROJECT_ROOT = Path(__file__).resolve().parents[4]
RUNS_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(
    0, str(PROJECT_ROOT / "pipeline" / "experiments" / "tech_blog_engineering_focus_29" / "scripts")
)
from import_manual_focus_responses import NO_CONTENT_MARKERS

# 요약만 하는 단순 작업이라 작은 모델로 — #274 비용 계획(meteorqz6).
MODEL_NAME = "claude-haiku-4-5-20251001"
FOCUS_VERSION = "refresh-loop-v1"
BATCH_SIZE = 8
EXCERPT_SECTION_CHARS = 1200

# #246(그라운딩 프롬프트)과 같은 시스템 프롬프트에 "기술 내용 없음"
# 판정 규칙만 더했다 — _29/extract_engineering_focus.py의 SYSTEM_PROMPT.
SYSTEM_PROMPT = """
당신은 기업 기술블로그의 엔지니어링 주제를 정규화하는 분석기입니다.

각 게시글에서 '이 글이 실제로 다루는 핵심 엔지니어링 문제와 접근 방식'을
engineering_focus 한 문장으로 작성하세요.

이 결과는 서로 비슷한 엔지니어링 게시글을 의미적으로 그룹화하는 데 사용됩니다.

규칙:

1. 회사명이나 글의 분위기가 아니라 실제 기술 문제를 중심으로 작성하세요.

2. 가능한 경우 다음 두 요소를 포함하세요.
   - 어떤 엔지니어링 문제/목표가 있었는지
   - 어떤 기술적 접근으로 해결하거나 검증했는지

3. 구체적인 기술이나 시스템이 글에 명시되어 있다면 포함하세요.
   예:
   Redis, SSE, RAG, Kafka, RDB Task Queue, React, Kubernetes

4. 다음과 같이 지나치게 일반적인 문장은 금지합니다.
   - 시스템을 개선한 경험
   - 개발 생산성을 높인 경험
   - 기술을 활용해 문제를 해결한 경험

5. 제공된 텍스트에 없는 내용을 추측하지 마세요.

6. 프로젝트명이나 행사명 자체보다 엔지니어링 의미가 드러나도록 작성하세요.

7. 한 문장으로 작성하세요.

8. 기술 영역 이름을 미리 정해서 붙이지 마세요.
   예:
   - "백엔드 영역"
   - "AI 영역"
   - "클라우드 영역"
   같은 사전 정의 taxonomy를 생성하지 마세요.

9. 본문은 앞부분, 중간부분, 뒷부분으로 나뉘어 제공될 수 있습니다.
   앞부분의 문제 설명만 보고 판단하지 말고,
   중간/뒷부분에서 실제로 선택·구현한 해결 방식까지 확인하세요.

10. 제목에서 핵심 기술이나 접근 방식이 명시되어 있다면,
    본문과 모순되지 않는 한 engineering_focus에 반영하세요.

11. 글에 엔지니어링 내용이 없으면(웨비나·행사 홍보·뉴스레터·채용
    공고 등) engineering_focus를 "엔지니어링 내용이 없음" 이라고만
    정확히 쓰세요. 다른 말을 덧붙이지 마세요.
"""

HTML_WS_RE = re.compile(r"\s+")


class FocusResult(BaseModel):
    article_id: str
    engineering_focus: str


class FocusBatch(BaseModel):
    results: list[FocusResult]


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def normalize_text(text: str) -> str:
    if not text:
        return ""
    return HTML_WS_RE.sub(" ", html.unescape(text)).strip()


def create_excerpt(content: str) -> str:
    content = normalize_text(content)
    size = EXCERPT_SECTION_CHARS
    if len(content) <= size * 3:
        return content
    start = content[:size]
    mid = max(0, len(content) // 2 - size // 2)
    middle = content[mid : mid + size]
    end = content[-size:]
    return f"[본문 앞부분]\n{start}\n\n[본문 중간부분]\n{middle}\n\n[본문 뒷부분]\n{end}"


def estimate_tokens(text: str) -> int:
    """한글 1~2자 ≈ 1토큰으로 거칠게 추정한다(예산 가드용, 과금 계산 아님)."""
    return max(1, len(text) // 2)


def is_no_content(focus: str) -> bool:
    return any(marker in focus for marker in NO_CONTENT_MARKERS)


def load_target_articles(run_id: str, company: str | None) -> list[dict]:
    path = RUNS_DIR / run_id / "articles.json"
    articles = load_json(path)
    targets = []
    for a in articles:
        if company and a["company"] != company:
            continue
        if a.get("validation", {}).get("status") != "pass":
            continue
        if not a.get("content"):
            continue
        targets.append(a)
    return targets


def build_payload(articles: list[dict]) -> list[dict]:
    return [
        {
            "article_id": a["article_id"],
            "title": normalize_text(a["title"]),
            "excerpt": create_excerpt(a["content"]),
        }
        for a in articles
    ]


def extract_focus_batch(client: Anthropic, articles: list[dict]) -> tuple[list[FocusResult], dict]:
    payload = build_payload(articles)
    message = client.messages.parse(
        model=MODEL_NAME,
        max_tokens=2000,
        system=SYSTEM_PROMPT,
        messages=[
            {
                "role": "user",
                "content": "다음 게시글 각각의 engineering_focus를 작성하세요.\n\n"
                + json.dumps(payload, ensure_ascii=False, indent=2),
            }
        ],
        output_format=FocusBatch,
    )
    results = message.parsed_output.results
    expected = {a["article_id"] for a in articles}
    returned = [r.article_id for r in results]
    if len(returned) != len(set(returned)) or set(returned) != expected:
        raise ValueError("LLM 응답의 article_id가 입력과 일치하지 않거나 중복됩니다.")
    usage = {
        "input_tokens": message.usage.input_tokens,
        "output_tokens": message.usage.output_tokens,
    }
    return results, usage


def extract_focus_split(client: Anthropic, articles: list[dict]) -> tuple[list[FocusResult], dict]:
    """응답의 article_id 가 어긋나면 그 묶음만 반으로 나눠 다시 부른다 (#341).

    첫 갱신(12/23)에서 여기어때 19건 · 메가존 145건이 묶음 하나의 id 불일치로 회사 전체가
    멈췄다. 한 건까지 나눠도 어긋나면 그때는 멈춘다.
    """
    try:
        return extract_focus_batch(client, articles)
    except ValueError as err:
        if len(articles) == 1:
            raise
        print(f"  ! {err} — {len(articles)}건 묶음을 나눠 다시 부릅니다")
    half = len(articles) // 2
    first, first_usage = extract_focus_split(client, articles[:half])
    second, second_usage = extract_focus_split(client, articles[half:])
    usage = {k: first_usage[k] + second_usage[k] for k in ("input_tokens", "output_tokens")}
    return first + second, usage


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--collect-run",
        default=os.getenv("REFRESH_COLLECT_RUN"),
        help="data/work/incremental_collect/runs/<이 값> (기본: REFRESH_COLLECT_RUN)",
    )
    parser.add_argument("--company", default=os.getenv("REFRESH_COMPANY"), help="이 회사만 (기본: REFRESH_COMPANY)")
    parser.add_argument(
        "--loop-dir",
        default=os.getenv("REFRESH_LOOP_DIR"),
        help="결과를 쓸 data/research/refresh_loop/<loop_id> (기본: REFRESH_LOOP_DIR)",
    )
    parser.add_argument(
        "--budget-tokens",
        type=int,
        default=100_000,
        help="누적 추정 입력 토큰이 이 값을 넘으면 멈춤 (REFRESH_TOKEN_BUDGET_LEFT가 있으면 그 값을 우선 씀)",
    )
    args = parser.parse_args()

    if not args.collect_run or not args.loop_dir:
        raise SystemExit("--collect-run · --loop-dir 가 필요합니다 (또는 REFRESH_COLLECT_RUN · REFRESH_LOOP_DIR).")

    budget_left_env = os.getenv("REFRESH_TOKEN_BUDGET_LEFT")
    budget_tokens = int(budget_left_env) if budget_left_env else args.budget_tokens
    if not os.getenv("ANTHROPIC_API_KEY"):
        raise SystemExit("ANTHROPIC_API_KEY가 설정돼 있지 않습니다.")

    targets = load_target_articles(args.collect_run, args.company)
    if not targets:
        raise SystemExit(f"대상 글이 없습니다 (collect_run={args.collect_run}, company={args.company})")

    print(f"대상 {len(targets)}건 (검증 pass·본문 있음, collect_run={args.collect_run})")

    client = Anthropic()
    results: list[dict] = []
    budget_used = 0
    stopped_for_budget = False
    usage_totals = {"input_tokens": 0, "output_tokens": 0}

    for start in range(0, len(targets), BATCH_SIZE):
        batch = targets[start : start + BATCH_SIZE]
        batch_tokens = sum(estimate_tokens(a["content"]) for a in batch)
        if budget_used + batch_tokens > budget_tokens:
            print(f"예산 한도({budget_tokens:,} 토큰 추정) 초과 — 남은 {len(targets) - start}건은 건너뜀")
            stopped_for_budget = True
            break
        budget_used += batch_tokens

        focus_results, usage = extract_focus_split(client, batch)
        usage_totals["input_tokens"] += usage["input_tokens"]
        usage_totals["output_tokens"] += usage["output_tokens"]
        by_id = {r.article_id: r for r in focus_results}

        for article in batch:
            focus = normalize_text(by_id[article["article_id"]].engineering_focus)
            no_content = is_no_content(focus)
            item = {
                "article_id": article["article_id"],
                "company": article["company"],
                "title": normalize_text(article["title"]),
                "url": article["url"],
                "published_at": article.get("published_at"),
                "content_hash": article.get("content_hash"),
                "focus_version": FOCUS_VERSION,
                "model": MODEL_NAME,
                "engineering": {"status": "not_engineering", "by": "3"} if no_content else {"status": "ok"},
                "engineering_focus": None if no_content else focus,
            }
            results.append(item)
            marker = "✗ 비기술" if no_content else "✓"
            print(f"  {marker} [{article['company']}] {article['title']}")
            print(f"      → {focus}")

    eng_count = sum(1 for r in results if r["engineering"]["status"] == "ok")
    not_eng_count = len(results) - eng_count

    loop_dir = PROJECT_ROOT / args.loop_dir
    out_path = loop_dir / "summaries.json"
    save_json(out_path, results)

    step_report_path = os.getenv("REFRESH_STEP_REPORT")
    if step_report_path:
        save_json(
            Path(step_report_path),
            {
                "counts": {
                    "input": len(targets),
                    "processed": len(results),
                    "engineering": eng_count,
                    "not_engineering": not_eng_count,
                },
                "tokens": {
                    "input": usage_totals["input_tokens"],
                    "output": usage_totals["output_tokens"],
                    "cache_read": 0,
                },
                "human_touches": 0,
                "note": f"예산 초과로 중단됨 (추정 {budget_used:,} 토큰)" if stopped_for_budget else "",
            },
        )

    print()
    print(f"처리 {len(results)}/{len(targets)}건 — 기술 글 {eng_count} · 비기술 {not_eng_count}")
    print(f"실제 토큰 — 입력 {usage_totals['input_tokens']:,} · 출력 {usage_totals['output_tokens']:,}")
    print(f"결과: {out_path}")

    if stopped_for_budget:
        # 예산 한도로 일부만 처리됐는데 종료 코드가 0 이면 ④가 나머지를
        # 처리된 것처럼 이어서 돈다 — 멈춘 것으로 보이게 0 이 아닌 코드로
        # 끝낸다(meteorqz6 리뷰, #274).
        sys.exit(3)


if __name__ == "__main__":
    main()
