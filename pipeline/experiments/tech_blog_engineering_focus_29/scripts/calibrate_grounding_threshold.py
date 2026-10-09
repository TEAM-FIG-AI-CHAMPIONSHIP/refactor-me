"""#241: 요약(engineering_focus) ↔ 원문 대조의 "근거 있음" 기준치를 데이터로 정한다.

23:00 회의 결정 — 기준치를 투표로 정하지 않고, 대조군을 두고 재서 갈리는
지점으로 정한다 (mark_near_duplicates의 0.6을 정했던 방식과 같음).

  자기 글: 요약을 그 글 자신의 원문과 비교 (진짜 근거가 있는 경우)
  대조군:  같은 요약을 같은 회사의 다른 글 원문과 비교 (근거가 없어야 하는 경우)

비교 단위는 단어가 아니라 음절 bigram(글자 2개 묶음)이다. 한국어 조사 때문에
단어 단위로 보면 겹침이 낮게 나와 기준이 왜곡된다(#150에서 제목↔요약 대조가
같은 이유로 실패한 전례).

비교 척도는 대칭 Jaccard가 아니라 **포함률**(요약의 bigram 중 원문에도 있는
비율)이다. 요약은 몇 문장, 원문은 수천 자라 대칭 Jaccard(교집합/합집합)는
원문 쪽 분모가 커서 전부 0.0x대로 깔린다 — 요약 bigram이 원문에 다 있어도
최댓값이 작다. 포함률은 요약 쪽을 분모로 둬서 이 문제가 없다.

업스테이지처럼 원문이 영어/일본어인 회사는 요약이 늘 한국어라 포함률이
구조적으로 낮다 — 요약 품질과 무관한 신호라 한글 비중 30% 미만인 원문은
표본에서 뺀다 (`--min-hangul-ratio`).

대조군은 **쌍별로** 넣는다 — 여러 건을 평균 내면 노이즈가 묻혀 실제보다
낙관적인 오탐률이 나온다(ehlung 리뷰, PR #246: 평균으로는 오탐 0%였는데
쌍별로 보니 7~8%였다). 실제 채점(C의 GPT 비교, A의 레코드 판정)도 쌍
하나씩 보므로 쌍별 집계가 맞다. 시드를 여러 개 합쳐 표본을 늘린다
(`--seeds`).

이 스크립트는 ``career_compass_pipeline.grounding``의 함수를 그대로 쓴다 —
기준치를 정한 로직과 실제 쓰는 로직이 갈라지면 다음에 재현할 때 수치가
안 맞는다.

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/calibrate_grounding_threshold.py
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR.parents[2] / "src"))

from career_compass_pipeline.grounding import MIN_HANGUL_RATIO, grounding_score, hangul_ratio

PROJECT_ROOT = Path(__file__).resolve().parents[4]
ENGFOCUS_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "engineering_focus"
CONTENT_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
EXCLUSIONS_FILE = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "content_fetch_exclusions.json"

SELF_SAMPLES_PER_COMPANY = 3
CONTROL_SAMPLES_PER_SELF = 3


def load_companies(min_hangul_ratio: float) -> dict[str, tuple[list[str], dict[str, str], dict[str, str]]]:
    bad_ids = {
        e["article_id"]
        for e in json.loads(EXCLUSIONS_FILE.read_text(encoding="utf-8"))["excluded"]
    }

    companies = {}
    for ef_path in sorted(ENGFOCUS_DIR.glob("*.json")):
        company = ef_path.stem
        content_path = CONTENT_DIR / f"{company}.json"
        if not content_path.exists():
            continue

        ef_by_id = {it["article_id"]: it["engineering_focus"] for it in json.loads(ef_path.read_text(encoding="utf-8"))}
        content_by_id = {it["article_id"]: it["content"] for it in json.loads(content_path.read_text(encoding="utf-8"))}

        valid_ids = [
            aid
            for aid in ef_by_id
            if aid in content_by_id
            and aid not in bad_ids
            and hangul_ratio(content_by_id[aid]) >= min_hangul_ratio
        ]
        if len(valid_ids) >= 2:  # 대조군(다른 글)이 있으려면 최소 2건 필요
            companies[company] = (valid_ids, ef_by_id, content_by_id)

    return companies


def sample_scores(companies, seed: int) -> tuple[list[float], list[float]]:
    """자기 글 점수와, **쌍별**(평균 아님) 대조군 점수를 돌려준다."""
    rng = random.Random(seed)
    self_scores, other_scores = [], []

    for valid_ids, ef_by_id, content_by_id in companies.values():
        for aid in rng.sample(valid_ids, min(SELF_SAMPLES_PER_COMPANY, len(valid_ids))):
            summary = ef_by_id[aid]
            self_scores.append(grounding_score(summary, content_by_id[aid]))

            others = [x for x in valid_ids if x != aid]
            sample_others = rng.sample(others, min(CONTROL_SAMPLES_PER_SELF, len(others)))
            other_scores.extend(grounding_score(summary, content_by_id[o]) for o in sample_others)

    return self_scores, other_scores


def error_rates(self_scores: list[float], other_scores: list[float], threshold: float) -> tuple[float, float]:
    fn = sum(1 for s in self_scores if s < threshold) / len(self_scores)
    fp = sum(1 for o in other_scores if o >= threshold) / len(other_scores)
    return fn, fp


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seeds", type=int, nargs="+", default=[7, 99, 2024])
    parser.add_argument("--min-hangul-ratio", type=float, default=MIN_HANGUL_RATIO)
    args = parser.parse_args()

    companies = load_companies(args.min_hangul_ratio)
    total_articles = sum(len(v[0]) for v in companies.values())
    print(f"대조군 가능한 회사 수: {len(companies)}, 유효 article 수: {total_articles}")

    self_scores, other_scores = [], []
    for seed in args.seeds:
        s, o = sample_scores(companies, seed)
        self_scores += s
        other_scores += o

    print(f"표본 수(시드 {len(args.seeds)}개 합산): 자기글 {len(self_scores)}건 / 대조군(쌍별) {len(other_scores)}건")
    print()
    print(
        f"자기 글 — min {min(self_scores):.3f} / 평균 {sum(self_scores)/len(self_scores):.3f} "
        f"/ max {max(self_scores):.3f}"
    )
    print(
        f"대조군  — min {min(other_scores):.3f} / 평균 {sum(other_scores)/len(other_scores):.3f} "
        f"/ max {max(other_scores):.3f}"
    )
    print()
    print(f"{'기준치':>6s} {'놓침(FN)':>10s} {'오탐(FP)':>10s}")
    for t in (0.45, 0.50, 0.55, 0.58, 0.60, 0.62, 0.65, 0.70):
        fn, fp = error_rates(self_scores, other_scores, t)
        print(f"{t:>6.2f} {fn*100:>9.1f}% {fp*100:>9.1f}%")


if __name__ == "__main__":
    sys.exit(main())
