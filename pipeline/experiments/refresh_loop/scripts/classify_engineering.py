"""③' 이번 갱신 글이 엔지니어링 근거로 쓸 수 있는 글인지 Sonnet 5.5 로 다시 가른다 (#341).

첫 갱신(12/23)의 ③ 은 요약 프롬프트 규칙 11("웨비나 · 행사 홍보 · 뉴스레터 · 채용 공고 등은
'엔지니어링 내용이 없음'")로 기술 글을 걸렀다. 12/24 에 보니 Haiku 4.5 는 이 규칙을 느슨하게
써서 행사 현장 스케치 · 뉴스레터 · 수상 소식을 근거로 붙였고, 개발 글 일부를 걸렀다. 같은
프롬프트로 Sonnet 5.5 를 돌려도 웨비나 후기 · 고객 사례를 기술 글로 되살렸다(kt cloud 시험).
요약 프롬프트 안의 한 줄 규칙이라 모델이 요약을 쓰는 쪽에 기운다.

그래서 판정만 따로 묻는다. 기준은 규칙 11 과 9월 제목 필터(extract_engineering_focus.py:
카카오클라우드 "인사이트 · 지식 사전 · 상품 소개", 네이버 "FE News" 큐레이션)를 풀어 쓴 것이다.

대상은 ③ 결과 가운데 영역 근거로 붙은 글과 기술 글이 아니라고 걸러진 글이다. 대기 목록
(영역에 못 붙은 기술 글)은 근거가 아니라서 보지 않는다. 판정만 남기고 데이터는 고치지 않는다.
반영은 사람이 목록을 본 뒤 rejudge_engineering.py 가 회사마다 한다.

  python pipeline/experiments/refresh_loop/scripts/classify_engineering.py \\
      --source-glob 'data/research/refresh_loop/first-1223-*/summaries.json' \\
      --collect-run first-1223m --out data/research/refresh_loop/first-1224-rejudge/judgments.json
"""

from __future__ import annotations

import argparse
import glob
import json
import sys
from pathlib import Path

from anthropic import Anthropic
from pydantic import BaseModel

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EVIDENCE_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
RUNS_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import summarize_new_articles as summarize

MODEL_NAME = "claude-sonnet-5-5"
BATCH_SIZE = 8

SYSTEM_PROMPT = """
당신은 기업 기술블로그 글이 '엔지니어링 근거'로 쓸 수 있는 글인지 가르는 분류기입니다.
고른 글은 그 회사가 기술 문제를 어떻게 풀었는지 보여 주는 근거로 쓰이고, 근거에서 개발자에게
권할 실습 과제를 만듭니다.

engineering = true: 기술 문제와, 그것을 설계 · 구현 · 운영 · 검증 · 분석한 방법을 설명하는 글.
회사 사례, 장애 회고, 튜토리얼, 기술 해설, 연구 · 논문 소개가 여기에 듭니다. 홍보 문장이
섞여 있어도 본문의 중심이 구체적인 기술 방법이면 true 입니다.

engineering = false: 기술 방법보다 소식 · 홍보 · 의견이 중심인 글.
- 행사 · 웨비나 · 세미나 · 밋업의 모집 안내, 후기, 현장 스케치
- 뉴스레터, 큐레이션 모음, 영상 공개 안내
- 채용 공고, 조직 · 문화 소개, 기술 방법이 거의 없는 인물 인터뷰
- 수상 소식, 제품 · 서비스 출시나 소개, 구현 방법이 거의 없는 고객 사례 홍보
- 시장 · 산업 동향, 트렌드 리포트, 경영 · 전략 칼럼

판단은 제목이 아니라 본문으로 하세요. 제목에 '후기' · '인사이트' · '인터뷰' 가 있어도 본문이
구체적인 기술 구현을 설명하면 true 이고, 제목이 기술 용어로 가득해도 본문이 제품 소개나 시장
설명뿐이면 false 입니다. 본문은 앞 · 중간 · 뒤 부분으로 나뉘어 제공될 수 있으니 끝까지 보세요.

category 에는 true 면 "엔지니어링", false 면 위 목록에서 가장 가까운 것을 짧게 쓰세요
(예: "행사 후기", "시장 동향", "제품 소개"). reason 은 그렇게 본 까닭을 한 문장으로 쓰세요.
"""


class Judgment(BaseModel):
    article_id: str
    engineering: bool
    category: str
    reason: str


class JudgmentBatch(BaseModel):
    results: list[Judgment]


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def evidence_ids() -> set[str]:
    return {
        ev["article_id"]
        for path in sorted(EVIDENCE_DIR.glob("group*_areas.json"))
        for company in load_json(path)
        for area in company["areas"]
        for ev in area.get("evidence", [])
    }


def judge_batch(client: Anthropic, articles: list[dict]) -> tuple[list[Judgment], dict]:
    message = client.messages.parse(
        model=MODEL_NAME,
        max_tokens=3000,
        system=SYSTEM_PROMPT,
        messages=[
            {
                "role": "user",
                "content": "다음 게시글 각각을 판정하세요.\n\n"
                + json.dumps(summarize.build_payload(articles), ensure_ascii=False, indent=2),
            }
        ],
        output_format=JudgmentBatch,
    )
    results = message.parsed_output.results
    if sorted(r.article_id for r in results) != sorted(a["article_id"] for a in articles):
        raise ValueError("응답의 article_id 가 입력과 맞지 않습니다")
    return results, {"input_tokens": message.usage.input_tokens, "output_tokens": message.usage.output_tokens}


def judge_split(client: Anthropic, articles: list[dict]) -> tuple[list[Judgment], dict]:
    """id 가 어긋나면 그 묶음만 반으로 나눠 다시 부른다(③ 과 같은 방식)."""
    try:
        return judge_batch(client, articles)
    except ValueError as err:
        if len(articles) == 1:
            raise
        print(f"  ! {err} — {len(articles)}건 묶음을 나눠 다시 부릅니다")
    half = len(articles) // 2
    first, a = judge_split(client, articles[:half])
    second, b = judge_split(client, articles[half:])
    return first + second, {k: a[k] + b[k] for k in a}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--source-glob", required=True, help="다시 볼 ③ 결과(summaries.json)들")
    parser.add_argument("--collect-run", required=True, help="본문을 읽을 수집 실행")
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    summaries = [s for path in sorted(glob.glob(str(PROJECT_ROOT / args.source_glob))) for s in load_json(Path(path))]
    attached_ids = evidence_ids()
    targets = [
        s
        for s in summaries
        if s["engineering"]["status"] != "ok" or s["article_id"] in attached_ids
    ]
    articles = {a["article_id"]: a for a in load_json(RUNS_DIR / args.collect_run / "articles.json")}
    out = PROJECT_ROOT / args.out
    done = {j["article_id"]: j for j in load_json(out)["judgments"]} if out.exists() else {}
    todo = [s for s in targets if s["article_id"] not in done]
    print(f"③ 결과 {len(summaries)}건 · 다시 볼 글 {len(targets)}건 · 남은 {len(todo)}건")

    client = Anthropic()
    usage = load_json(out)["usage"] if out.exists() else {"input_tokens": 0, "output_tokens": 0}
    for start in range(0, len(todo), BATCH_SIZE):
        batch = todo[start : start + BATCH_SIZE]
        results, used = judge_split(client, [articles[s["article_id"]] for s in batch])
        by_id = {r.article_id: r for r in results}
        for s in batch:
            r = by_id[s["article_id"]]
            done[s["article_id"]] = {
                "article_id": s["article_id"],
                "company": s["company"],
                "title": s["title"],
                "url": s["url"],
                "haiku": "engineering" if s["engineering"]["status"] == "ok" else "not_engineering",
                "attached": s["article_id"] in attached_ids,
                "sonnet": "engineering" if r.engineering else "not_engineering",
                "category": r.category,
                "reason": r.reason,
            }
        for key in usage:
            usage[key] += used[key]
        save_json(out, {"model": MODEL_NAME, "usage": usage, "judgments": list(done.values())})
        print(f"  {len(done)}/{len(targets)} · 토큰 입력 {usage['input_tokens']:,} 출력 {usage['output_tokens']:,}", flush=True)


if __name__ == "__main__":
    main()
