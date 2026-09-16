"""F-02 로드맵 3단계: 프로젝트 방향 제안 생성 (LLM 2차 호출).

Area 추출(build_areas_per_company.py)과는 별개의 프롬프트/호출이다.

  입력: Area(이름+설명) + 그 Area에 배정된 게시글들의 본문 전체
        (fetch_article_content.py가 로컬에 캐시해 둔 것)
  출력: 신규 프로젝트 제안 2~3개, 심화 제안 3개 이상
        모든 제안은 근거(article_id + 원문에서 그대로 가져온 인용)를
        최소 1개 이상 가져야 하고, 다른 회사에도 그대로 적용되는
        일반론이면 안 된다.

근거 검증은 LLM이 아니라 코드로 한다: 제안에 달린 인용문이 실제로
해당 article_id 본문에 (공백 정규화 기준) 존재하는지 확인해서,
없으면 그 인용을 버리고, 인용이 하나도 안 남은 제안은 통째로 버린다.
"환각 근거"가 결과에 남지 않게 하는 것이 이 검증의 목적이다.

이 단계에서 근거는 제안에 붙는 걸로 끝난다 — 별도 타임라인 화면은
이 스크립트의 범위가 아니다 (로드맵 4단계).

사용법:
  python3 generate_project_proposals.py                  # 전체 회사
  python3 generate_project_proposals.py --company "쏘카"
  python3 generate_project_proposals.py --dry-run         # API 호출 없이
                                                            # 본문 커버리지만 점검

회사 단위로 바로 저장하고, 이미 proposals가 있는 Area는 건너뛰므로
중간에 끊겨도(타임아웃, Ctrl-C 등) 재실행하면 이어서 처리된다.

같은 파일을 두 프로세스가 동시에 열고 각자 저장하면 한쪽이 완료한
회사가 다른 쪽의 옛 스냅샷에 덮여 사라질 수 있어서(둘 다 회사 목록
전체를 메모리에 들고 있다가 파일 전체를 다시 쓰기 때문), 실행 중엔
잠금 파일로 동시 실행을 막는다 — 새 터미널에서 또 돌리기 전에 먼저
끝났는지 확인하고 돌릴 것.
"""

import argparse
import json
import os
import re
import time

from pathlib import Path
from typing import List

from pydantic import BaseModel

PROJECT_ROOT = Path(__file__).resolve().parents[4]

RESEARCH_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"

LOCK_FILE = (
    PROJECT_ROOT
    / "data"
    / "work"
    / "tech_blog_engineering_focus_29"
    / "generate_proposals.lock"
)


def pid_alive(pid):
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def acquire_lock():
    if LOCK_FILE.exists():
        try:
            info = json.loads(LOCK_FILE.read_text())
            other_pid = info.get("pid")
        except (json.JSONDecodeError, OSError):
            other_pid = None

        if other_pid and pid_alive(other_pid):
            raise RuntimeError(
                f"이미 다른 generate_project_proposals.py가 실행 중입니다 "
                f"(pid={other_pid}). 같은 파일을 동시에 쓰면 한쪽 결과가 "
                f"사라질 수 있어서 중복 실행을 막습니다. 그 프로세스가 "
                f"끝난 뒤 다시 실행하세요."
            )

        print(f"(오래된 잠금 파일 발견 — 정리하고 계속 진행: {LOCK_FILE})")

    LOCK_FILE.parent.mkdir(parents=True, exist_ok=True)
    LOCK_FILE.write_text(
        json.dumps({"pid": os.getpid(), "started_at": time.time()})
    )


def release_lock():
    try:
        LOCK_FILE.unlink()
    except FileNotFoundError:
        pass

CONTENT_DIR = (
    PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
)

AREA_FILES = [
    "group1_areas.json",
    "group2_areas.json",
    "group3_areas.json",
    "group4_areas.json",
]

PILOT_FILE = "track_b_pilot_areas.json"

MODEL_NAME = "claude-sonnet-5"

MIN_ARTICLES_WITH_CONTENT = 2

MIN_NEW_PROPOSALS = 2
MIN_DEEP_PROPOSALS = 3

MAX_RETRIES = 3


SYSTEM_PROMPT = """
당신은 개발자 취업준비생을 위한 커리어 코치입니다. 어떤 회사가 기술
블로그에서 반복해서 다뤄온 하나의 엔지니어링 영역(Area)과, 그 영역에
속한 게시글 본문 전체를 받아서, 이 회사를 준비하는 지원자가 실제로
해볼 만한 "프로젝트 방향"을 제안합니다.

두 종류를 제안하세요:

1. 신규 제안 (new_proposals) — 2~3개
   이 회사가 이 영역에서 실제로 겪은 문제나 쓴 기법에서 아이디어를
   가져오되, 회사가 이미 한 일을 그대로 베끼는 게 아니라, 지원자가
   포트폴리오로 새로 만들어볼 수 있는 프로젝트를 제안하세요.

2. 심화 제안 (deep_dive_proposals) — 3개 이상
   회사가 실제로 한 일을 더 깊이 이해하거나, 재현하거나, 확장해보는
   학습/실습 방향을 제안하세요.

규칙 (반드시 지키세요):

- 모든 제안은 evidence를 최소 1개 포함해야 합니다. evidence는
  article_id와, 그 게시글 본문에서 실제로 그대로 가져온 문장 또는
  구절(quote)입니다. quote는 절대 지어내거나 요약하지 말고, 제공된
  본문에 있는 표현을 그대로 옮기세요 — 나중에 코드로 본문에 실제로
  있는지 대조하고, 없으면 그 제안이 통째로 버려집니다.

- "다른 회사에도 그대로 적용되는 일반론"은 금지합니다. 예를 들어
  "확장성을 고려하세요", "테스트 커버리지를 높이세요", "모니터링을
  강화하세요" 같은, 이 회사·이 영역이 아니어도 아무 데나 쓸 수 있는
  뻔한 제안은 쓰지 마세요. 제안 description에는 본문에 등장하는
  구체적인 기술/시스템/도메인 용어가 최소 하나는 들어가야 합니다.

- title은 한국어로 간결하게, description은 2~4문장으로 구체적으로
  쓰세요.
"""


class ProposalEvidence(BaseModel):
    article_id: str
    quote: str


class Proposal(BaseModel):
    title: str
    description: str
    evidence: List[ProposalEvidence]


class ProposalSet(BaseModel):
    new_proposals: List[Proposal]
    deep_dive_proposals: List[Proposal]


def safe_filename(name):
    return name.replace("/", "_").replace(" ", "_")


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def load_content_cache(company):
    path = CONTENT_DIR / f"{safe_filename(company)}.json"

    if not path.exists():
        return {}

    return {item["article_id"]: item["content"] for item in load_json(path)}


def normalize(text):
    return re.sub(r"\s+", " ", text).strip()


def verify_grounding(proposal_set, content_by_id):
    """quote가 실제로 해당 article_id 본문에 있는지 확인한다. 없는
    evidence는 버리고, evidence가 하나도 안 남은 제안은 통째로 버린다.
    (공백/줄바꿈 차이는 무시하는 정규화 기준 부분 문자열 매칭)"""

    dropped_evidence = 0
    dropped_proposals = 0

    def filter_list(proposals):
        nonlocal dropped_evidence, dropped_proposals

        kept = []

        for proposal in proposals:
            grounded_evidence = []

            for ev in proposal.evidence:
                content = content_by_id.get(ev.article_id)

                if content and normalize(ev.quote) in normalize(content):
                    grounded_evidence.append(ev)
                else:
                    dropped_evidence += 1

            if grounded_evidence:
                proposal.evidence = grounded_evidence
                kept.append(proposal)
            else:
                dropped_proposals += 1

        return kept

    proposal_set.new_proposals = filter_list(proposal_set.new_proposals)
    proposal_set.deep_dive_proposals = filter_list(proposal_set.deep_dive_proposals)

    return proposal_set, dropped_evidence, dropped_proposals


def build_payload(area, articles):
    return {
        "area_name": area["area_name"],
        "area_description": area["area_description"],
        "articles": [
            {
                "article_id": a["article_id"],
                "title": a["title"],
                "content": a["content"],
            }
            for a in articles
        ],
    }


def generate_for_area(client, company, area, articles):
    payload = build_payload(area, articles)

    last_error = None

    for attempt in range(MAX_RETRIES):
        message = client.messages.parse(
            model=MODEL_NAME,
            max_tokens=8000,
            thinking={"type": "disabled"},
            system=SYSTEM_PROMPT,
            messages=[
                {
                    "role": "user",
                    "content": (
                        f"회사: {company}\n\n"
                        "다음 Area와 게시글 본문을 바탕으로 프로젝트 "
                        "방향을 제안하세요.\n\n"
                        + json.dumps(payload, ensure_ascii=False, indent=2)
                    ),
                }
            ],
            output_format=ProposalSet,
        )

        result = message.parsed_output

        valid_ids = {a["article_id"] for a in articles}
        unknown_ids = {
            ev.article_id
            for proposal in result.new_proposals + result.deep_dive_proposals
            for ev in proposal.evidence
            if ev.article_id not in valid_ids
        }

        if unknown_ids:
            last_error = f"모르는 article_id 인용: {unknown_ids}"
            print(f"    재시도 ({attempt + 1}/{MAX_RETRIES}): {last_error}")
            continue

        if (
            len(result.new_proposals) < MIN_NEW_PROPOSALS
            or len(result.deep_dive_proposals) < MIN_DEEP_PROPOSALS
        ):
            last_error = (
                f"제안 개수 부족: new={len(result.new_proposals)} "
                f"deep={len(result.deep_dive_proposals)}"
            )
            print(f"    재시도 ({attempt + 1}/{MAX_RETRIES}): {last_error}")
            continue

        return result

    print(f"    실패, 건너뜀: {last_error}")
    return None


def process_company(client, company_obj, dry_run, force):
    company = company_obj["company"]
    content_by_id = load_content_cache(company)

    print()
    print("#" * 60)
    print(company)
    print("#" * 60)

    for area in company_obj.get("areas") or []:
        if not force and "proposals" in area:
            print(f"  - {area['area_name']}: 이미 있음 — 건너뜀")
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

        coverage = f"{len(articles)}/{len(evidence)}"

        if len(articles) < MIN_ARTICLES_WITH_CONTENT:
            print(f"  - {area['area_name']}: 본문 커버리지 {coverage} — 건너뜀 (부족)")
            continue

        print(f"  - {area['area_name']}: 본문 커버리지 {coverage}")

        if dry_run:
            continue

        result = generate_for_area(client, company, area, articles)

        if result is None:
            continue

        result, dropped_evidence, dropped_proposals = verify_grounding(
            result, content_by_id
        )

        if dropped_evidence or dropped_proposals:
            print(
                f"    근거 검증: evidence {dropped_evidence}건, "
                f"제안 {dropped_proposals}건 제거됨"
            )

        area["proposals"] = {
            "new": [p.model_dump() for p in result.new_proposals],
            "deep_dive": [p.model_dump() for p in result.deep_dive_proposals],
        }

        print(
            f"    최종: 신규 {len(result.new_proposals)}개, "
            f"심화 {len(result.deep_dive_proposals)}개"
        )


def main():
    parser = argparse.ArgumentParser(
        description="Area별 프로젝트 방향 제안을 생성해 evidence 옆에 붙인다"
    )
    parser.add_argument(
        "--company",
        action="append",
        default=None,
        help="이 회사만 대상으로 (반복 지정 가능, 기본: 전부)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="API 호출 없이 Area별 본문 커버리지만 출력",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="이미 proposals가 있는 Area도 다시 생성",
    )
    args = parser.parse_args()

    company_allowlist = set(args.company) if args.company else None

    client = None

    if not args.dry_run:
        if not os.getenv("ANTHROPIC_API_KEY"):
            raise RuntimeError("ANTHROPIC_API_KEY가 설정되어 있지 않습니다.")

        from anthropic import Anthropic

        client = Anthropic()

        acquire_lock()

    try:
        files = [RESEARCH_DIR / name for name in AREA_FILES] + [RESEARCH_DIR / PILOT_FILE]

        for path in files:
            if not path.exists():
                continue

            data = load_json(path)

            for company_obj in data:
                if company_allowlist and company_obj["company"] not in company_allowlist:
                    continue

                process_company(client, company_obj, args.dry_run, args.force)

                if not args.dry_run:
                    # 회사 단위로 바로 저장한다 — 전체 실행이 중간에 끊겨도
                    # (타임아웃 등) 이미 끝난 회사 결과는 남고, 재실행하면
                    # proposals가 이미 있는 Area는 건너뛰고 이어서 처리된다.
                    save_json(path, data)

            if not args.dry_run:
                print(f"저장: {path}")
    finally:
        if not args.dry_run:
            release_lock()


if __name__ == "__main__":
    main()
