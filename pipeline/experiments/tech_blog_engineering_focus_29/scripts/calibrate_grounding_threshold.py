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

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/calibrate_grounding_threshold.py
"""

from __future__ import annotations

import argparse
import json
import random
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
ENGFOCUS_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "engineering_focus"
CONTENT_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
EXCLUSIONS_FILE = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "content_fetch_exclusions.json"

SELF_SAMPLES_PER_COMPANY = 3
CONTROL_SAMPLES_PER_SELF = 3


def bigrams(text: str) -> set[str]:
    cleaned = re.sub(r"[^가-힣A-Za-z0-9]", "", text)
    return {cleaned[i : i + 2] for i in range(len(cleaned) - 1)}


def containment(focus_bigrams: set[str], content_bigrams: set[str]) -> float:
    """focus(요약)의 bigram 중 content(원문)에도 있는 비율. 비대칭 — 요약 쪽이 분모."""
    if not focus_bigrams:
        return 0.0
    return len(focus_bigrams & content_bigrams) / len(focus_bigrams)


def hangul_ratio(text: str) -> float:
    hangul = len(re.findall(r"[가-힣]", text))
    total = len(re.sub(r"\s", "", text))
    return hangul / total if total else 0.0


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
    rng = random.Random(seed)
    self_scores, other_scores = [], []

    for valid_ids, ef_by_id, content_by_id in companies.values():
        for aid in rng.sample(valid_ids, min(SELF_SAMPLES_PER_COMPANY, len(valid_ids))):
            focus_bg = bigrams(ef_by_id[aid])
            self_scores.append(containment(focus_bg, bigrams(content_by_id[aid])))

            others = [x for x in valid_ids if x != aid]
            sample_others = rng.sample(others, min(CONTROL_SAMPLES_PER_SELF, len(others)))
            other_ovs = [containment(focus_bg, bigrams(content_by_id[o])) for o in sample_others]
            other_scores.append(sum(other_ovs) / len(other_ovs))

    return self_scores, other_scores


def error_rates(self_scores: list[float], other_scores: list[float], threshold: float) -> tuple[float, float]:
    fn = sum(1 for s in self_scores if s < threshold) / len(self_scores)
    fp = sum(1 for o in other_scores if o >= threshold) / len(other_scores)
    return fn, fp


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--min-hangul-ratio", type=float, default=0.3)
    args = parser.parse_args()

    companies = load_companies(args.min_hangul_ratio)
    total_articles = sum(len(v[0]) for v in companies.values())
    print(f"대조군 가능한 회사 수: {len(companies)}, 유효 article 수: {total_articles}")

    self_scores, other_scores = sample_scores(companies, args.seed)
    print(f"표본 수: 자기글 {len(self_scores)}건 / 대조군 {len(other_scores)}건")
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
    for t in (0.40, 0.45, 0.48, 0.50, 0.52, 0.55, 0.60, 0.65):
        fn, fp = error_rates(self_scores, other_scores, t)
        print(f"{t:>6.2f} {fn*100:>9.1f}% {fp*100:>9.1f}%")


if __name__ == "__main__":
    sys.exit(main())
