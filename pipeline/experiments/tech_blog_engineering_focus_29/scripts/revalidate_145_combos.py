"""#145 — 인용 정확도가 검증되지 않았던 15개 조합을 다시 검증한다 (#241).

`data/README.md`의 "근거 인용 정확도가 검증되지 않은 조합" 15개는, 본문
캐시(`manual_content`)가 6개 회사에서 원문이 아니라 AI 요약체로 채워져
있어서 `evidence.quote`가 원문에 실제로 있는지 대조하는 검증이 훼손된
기준과 대조됐던 조합이다. 이제 원문을 전부 새로 받았으니(#240, 1,044건),
같은 조합을 engineering_focus ↔ 원문 기준(`grounding.is_grounded()`,
기준치 0.56)으로 다시 검증한다.

PR #245의 18건(위젯/네비게이션 오염)은 "원문 확보 실패"로 여전히 제외
대상이며 `no_original`로 집계한다 — unknown ≠ 탈락.

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/revalidate_145_combos.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR.parents[2] / "src"))

from career_compass_pipeline.grounding import is_grounded

PROJECT_ROOT = Path(__file__).resolve().parents[4]
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
ENGFOCUS_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "engineering_focus"
CONTENT_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
EXCLUSIONS_FILE = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "content_fetch_exclusions.json"

# #145에서 "인용 정확도 검증 안 됨"으로 분류된 15개 조합 (data/README.md 표 그대로).
COMBOS = [
    "kt-cloud/backend",
    "kt-cloud/data-ai",
    "line-plus/data-ai",
    "line-plus/backend",
    "line-plus/mobile",
    "oliveyoung/backend",
    "oliveyoung/frontend",
    "kurly/data-ai",
    "kurly/backend",
    "kurly/frontend",
    "hancom/data-ai",
    "hancom/backend",
    "com2us/data-ai",
    "com2us/backend",
    "com2us/mobile",
]


def safe_filename(name: str) -> str:
    return name.replace("/", "_").replace(" ", "_")


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def revalidate_combo(combo: str, bad_ids: set[str]) -> dict:
    published = load_json(PUBLISHED_DIR / f"{combo}.json")
    company_name = published["company"]["name"]
    safe_name = safe_filename(company_name)

    ef_path = ENGFOCUS_DIR / f"{safe_name}.json"
    content_path = CONTENT_DIR / f"{safe_name}.json"
    ef_by_id = {it["article_id"]: it["engineering_focus"] for it in load_json(ef_path)} if ef_path.exists() else {}
    content_by_id = {it["article_id"]: it["content"] for it in load_json(content_path)} if content_path.exists() else {}

    counts = {"pass": 0, "fail": 0, "unknown_no_original": 0, "unknown_no_focus": 0, "unknown_non_korean": 0}
    details = []

    for ev in published["evidence"]:
        if ev.get("source") != "blog":
            continue
        article_id = ev["id"].removeprefix("ev-")

        if article_id in bad_ids or article_id not in content_by_id:
            counts["unknown_no_original"] += 1
            details.append((article_id, "unknown", "no_original"))
            continue

        focus = ef_by_id.get(article_id)
        if not focus:
            counts["unknown_no_focus"] += 1
            details.append((article_id, "unknown", "no_focus"))
            continue

        grounded = is_grounded(focus, content_by_id[article_id])
        if grounded is None:
            counts["unknown_non_korean"] += 1
            details.append((article_id, "unknown", "non_korean"))
        elif grounded:
            counts["pass"] += 1
            details.append((article_id, "pass", None))
        else:
            counts["fail"] += 1
            details.append((article_id, "fail", "below_threshold"))

    total = sum(counts.values())
    return {"combo": combo, "company": company_name, "total": total, "counts": counts, "details": details}


def main() -> None:
    bad_ids = {e["article_id"] for e in load_json(EXCLUSIONS_FILE)["excluded"]}

    results = [revalidate_combo(combo, bad_ids) for combo in COMBOS]

    grand_total = sum(r["total"] for r in results)
    grand_pass = sum(r["counts"]["pass"] for r in results)
    grand_fail = sum(r["counts"]["fail"] for r in results)
    grand_unknown = grand_total - grand_pass - grand_fail

    print(f"{'조합':20s} {'전체':>5s} {'pass':>5s} {'fail':>5s} {'unknown':>8s}")
    for r in results:
        unknown = r["total"] - r["counts"]["pass"] - r["counts"]["fail"]
        print(f"{r['combo']:20s} {r['total']:5d} {r['counts']['pass']:5d} {r['counts']['fail']:5d} {unknown:8d}")

    print()
    print(f"합계: {grand_total}건 — pass {grand_pass} · fail {grand_fail} · unknown {grand_unknown}")
    print(
        f"(pass 비율 {grand_pass/grand_total*100:.1f}% · fail {grand_fail/grand_total*100:.1f}% "
        f"· unknown {grand_unknown/grand_total*100:.1f}%)"
    )

    return results


if __name__ == "__main__":
    main()
