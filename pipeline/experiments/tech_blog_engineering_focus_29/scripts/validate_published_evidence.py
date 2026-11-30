"""게시본 740건 전체에 요약↔원문 근거 측정을 돌린다 (#241, C의 #251 요청).

C가 #251 리뷰(DaeunSon·meteorqz6)에서 부탁한 것 — "우리 요약이 원문에
근거하는가"를 표본(8+2 조합)이 아니라 **게시본 전체**로 보여주는 숫자.
표본은 #145 15조합·원문 확보 실패·토스를 일부러 뺐어서 "골라낸 숫자"라는
지적을 받을 수 있다. 이 스크립트는 `data/published`의 79개 조합 전부를
돈다 — 15조합만 보는 ``revalidate_145_combos.py``의 상위 호환이다.

블로그 evidence 인용은 788건이지만 같은 글이 여러 조합의 근거로 중복
인용돼서, 고유 글 수는 740건이다(팀이 쓰는 기준선 숫자와 같음). 판정은
고유 글 기준으로 한 번만 센다.

글 단위 판정(article_id → status·reason·score, 본문 없음)은
``grounding_check.json``으로 커밋된다 — ``dead_link_check.json``·
``freshness_check.json``과 같은 모양이다. 이 스크립트는 원문
(``data/work``, 사람마다 로컬 커버리지가 다름)이 전 회사에 다 있어야
돌아가지만, 그 결과 파일만 있으면 원문 없이도 ``stage_report.py``를
재현할 수 있다(ehlung·meteorqz6 리뷰, PR #262).

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/validate_published_evidence.py
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR.parents[2] / "src"))

from career_compass_pipeline.grounding import grounding_score, is_grounded
from career_compass_pipeline.near_duplicates import find_near_duplicates

PROJECT_ROOT = Path(__file__).resolve().parents[4]
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
ENGFOCUS_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "engineering_focus"
CONTENT_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
EXCLUSIONS_FILE = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "content_fetch_exclusions.json"
GROUNDING_CHECK_FILE = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "grounding_check.json"


def safe_filename(name: str) -> str:
    return name.replace("/", "_").replace(" ", "_")


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def validate_combo(
    combo_path: Path, bad_ids: set[str], cache: dict
) -> list[tuple[str, str, str | None, float | None]]:
    published = load_json(combo_path)
    company_name = published["company"]["name"]

    if company_name not in cache:
        safe_name = safe_filename(company_name)
        ef_path = ENGFOCUS_DIR / f"{safe_name}.json"
        content_path = CONTENT_DIR / f"{safe_name}.json"
        ef_by_id = {it["article_id"]: it["engineering_focus"] for it in load_json(ef_path)} if ef_path.exists() else {}
        content_by_id = {it["article_id"]: it["content"] for it in load_json(content_path)} if content_path.exists() else {}
        cache[company_name] = (ef_by_id, content_by_id)
    ef_by_id, content_by_id = cache[company_name]

    details = []
    for ev in published["evidence"]:
        if ev.get("source") != "blog":
            continue
        article_id = ev["id"].removeprefix("ev-")

        if article_id in bad_ids or article_id not in content_by_id:
            details.append((article_id, "unknown", "no_original", None))
            continue

        focus = ef_by_id.get(article_id)
        if not focus:
            details.append((article_id, "unknown", "no_focus", None))
            continue

        content = content_by_id[article_id]
        grounded = is_grounded(focus, content)
        if grounded is None:
            details.append((article_id, "unknown", "non_korean", None))
        elif grounded:
            details.append((article_id, "pass", None, grounding_score(focus, content)))
        else:
            details.append((article_id, "fail", "below_threshold", grounding_score(focus, content)))

    return details


def stale_widget_contents(combo_paths: list[Path], bad_ids: set[str]) -> dict[str, list[str]]:
    """회사별로, 게시본 근거 글끼리 본문이 거의 같은(위젯) article_id 를 모은다."""
    cited: dict[str, set[str]] = {}
    for combo_path in combo_paths:
        published = load_json(combo_path)
        ids = cited.setdefault(published["company"]["name"], set())
        ids.update(ev["id"].removeprefix("ev-") for ev in published["evidence"] if ev.get("source") == "blog")

    stale: dict[str, list[str]] = {}
    for company, ids in sorted(cited.items()):
        content_path = CONTENT_DIR / f"{safe_filename(company)}.json"
        if not content_path.exists():
            continue
        contents = {
            it["article_id"]: it["content"]
            for it in load_json(content_path)
            if it["article_id"] in ids and it["article_id"] not in bad_ids
        }
        flagged = find_near_duplicates(contents)
        if flagged:
            stale[company] = sorted(flagged)
    return stale


def classify_all() -> tuple[
    dict[str, tuple[str, str | None, float | None]],
    dict[str, list[str]],
    list[tuple[str, str, str | None, float | None]],
    dict[str, list[tuple[str, str, str | None, float | None]]],
]:
    """79개 조합 전체를 돌려 ``article_id → (status, reason, score)`` 고유 판정을 낸다.

    이 함수를 돌리려면 원문(`CONTENT_DIR`, `data/work`)이 전 회사에 다
    있어야 한다 — 사람마다 로컬 커버리지가 다르다. 이 함수의 결과는
    `main()`이 `grounding_check.json`(article_id → status·reason·score,
    본문 없음)으로 커밋해서, 원문이 없는 사람(`stage_report.py`를 쓰는
    C 등)도 그 파일만으로 재현할 수 있게 한다(ehlung·meteorqz6 리뷰,
    PR #262) — "같은 블로그를 두 규칙으로 읽게 하지 않는다"와 같은
    이유로, 같은 판정을 두 번 계산하지 않는다.
    """
    bad_ids = {e["article_id"] for e in load_json(EXCLUSIONS_FILE)["excluded"]}
    cache: dict = {}

    combo_paths = sorted(p for p in PUBLISHED_DIR.glob("*/*.json") if p.name != "index.json")

    # 원문(`CONTENT_DIR`)은 `data/work`라 gitignore 대상이고 사람마다 로컬에
    # 받아둔 범위가 다르다. 모자란 채로 돌리면 "원문을 아직 안 받음"이 전부
    # no_original(원문 확보 실패)로 둔갑해서, 숫자가 틀린 채로 조용히 끝난다
    # — stage_report.py가 그 상태로 결과 파일을 덮어쓴 걸 DaeunSon이 발견
    # (PR #262). 원문이 모자라면 멈춘다.
    companies = {load_json(p)["company"]["name"] for p in combo_paths}
    have_content = {p.stem for p in CONTENT_DIR.glob("*.json")}
    missing = sorted(c for c in companies if safe_filename(c) not in have_content)
    if missing:
        raise SystemExit(
            f"원문({CONTENT_DIR.relative_to(PROJECT_ROOT)})이 없는 회사 {len(missing)}곳 — "
            f"먼저 원문을 받아 주세요: {missing[:5]}{' ...' if len(missing) > 5 else ''}"
        )

    # #359 리뷰(meteorqz6): 제외 목록에서 되찾은 글(`recovered`)은 더는 `no_original` 로
    # 빠지지 않는다. 그런데 원문 캐시는 사람마다 따로라, 예전에 받은 캐시에는 위젯 본문이
    # 남아 있을 수 있다. 그 캐시로 돌리면 위젯 글이 그대로 대조돼 fail 로 기록되고, 멈추지
    # 않고 결과 파일을 덮어쓴다. 처음 18건을 찾은 기준처럼 같은 회사의 근거 글끼리 본문이
    # 거의 같으면 위젯으로 보고 멈춘다.
    stale = stale_widget_contents(combo_paths, bad_ids)
    if stale:
        listed = ", ".join(f"{company} {len(ids)}건" for company, ids in stale.items())
        raise SystemExit(
            f"원문 캐시에 위젯으로 보이는 본문이 있습니다({listed}). 예전 추출로 받은 캐시입니다 — "
            "`recheck_fetch_exclusions.py --refresh-cache` 로 다시 받은 뒤 돌려 주세요."
        )

    all_details = []
    per_combo = {}
    for combo_path in combo_paths:
        combo = f"{combo_path.parent.name}/{combo_path.stem}"
        details = validate_combo(combo_path, bad_ids, cache)
        per_combo[combo] = details
        all_details.extend(details)

    combos_by_id: dict[str, list[str]] = {}
    for combo, details in per_combo.items():
        for article_id, _, _, _ in details:
            combos_by_id.setdefault(article_id, []).append(combo)

    unique: dict[str, tuple[str, str | None, float | None]] = {}
    for article_id, status, reason, score in all_details:
        unique[article_id] = (status, reason, score)

    return unique, combos_by_id, all_details, per_combo


def main() -> None:
    combo_paths = sorted(p for p in PUBLISHED_DIR.glob("*/*.json") if p.name != "index.json")
    print(f"조합 수: {len(combo_paths)}")

    unique, combos_by_id, all_details, per_combo = classify_all()

    print(f"evidence(blog) 인용 총건수(중복 포함): {len(all_details)}")

    # C가 부탁한 숫자는 740(고유 글) 기준 — 같은 글이 여러 조합의 근거로
    # 중복 인용돼도 한 번만 센다. article_id는 URL 기반 해시라 글 하나당
    # 판정도 하나로 고정된다.
    total = len(unique)
    dup_excess = len(all_details) - total  # 중복 인용으로 생긴 초과분
    dup_ids = [aid for aid, combos in combos_by_id.items() if len(combos) > 1]
    print(
        f"여러 조합에 걸쳐 인용된 글: {len(dup_ids)}개 "
        f"(중복 인용 {dup_excess}건 → {len(all_details)} - {dup_excess} = {total}건으로 줄어듦)"
    )
    assert len(all_details) - dup_excess == total  # 인용 총건수 - 중복분 = 고유 글 수

    status_counts = Counter(status for status, _, _ in unique.values())
    unknown_reason_counts = Counter(reason for status, reason, _ in unique.values() if status == "unknown")

    measurable = status_counts["pass"] + status_counts["fail"]

    print(f"고유 글 수: {total}")
    print()
    print(f"pass:    {status_counts['pass']:4d} ({status_counts['pass']/total*100:.1f}% / 전체 {total}건 기준)")
    print(f"fail:    {status_counts['fail']:4d} ({status_counts['fail']/total*100:.1f}% / 전체 {total}건 기준)")
    print(f"unknown: {status_counts['unknown']:4d} ({status_counts['unknown']/total*100:.1f}% / 전체 {total}건 기준)")
    print()
    # #240/C(#251) 집계 규칙 — unknown은 분모엔 넣되 통과/탈락 비율에서는 뺀다.
    print(
        f"대표 비율(측정 가능한 것 {measurable}건 중 pass): "
        f"{status_counts['pass']/measurable*100:.1f}% ({status_counts['pass']}/{measurable})"
    )
    print()
    print("unknown 세부:", dict(unknown_reason_counts))

    print()
    print(
        "=== 회사당 fail/unknown이 있는 조합만 (조합 단위 — 같은 글이 "
        "여러 조합에 걸치면 조합마다 한 번씩 세서 위 고유 글 수와 합이 다를 수 있음) ==="
    )
    for combo, details in per_combo.items():
        counts = Counter(status for _, status, _, _ in details)
        if counts["fail"] or counts["unknown"]:
            print(
                f"{combo:30s} 전체 {len(details):3d}  pass {counts['pass']:3d}  "
                f"fail {counts['fail']:3d}  unknown {counts['unknown']:3d}"
            )

    # 글 단위 판정을 커밋한다(본문은 안 넣음) — 404·신선도 체크처럼 다른
    # 체크도 article_id → 판정 파일을 커밋해 두는 것과 같은 모양으로
    # 맞춘다. 원문이 없는 사람도 `stage_report.py`를 이 파일만으로 돌릴
    # 수 있다(ehlung·meteorqz6 리뷰, PR #262).
    grounding_check = {
        article_id: {"status": status, "reason": reason, "score": round(score, 4) if score is not None else None}
        for article_id, (status, reason, score) in unique.items()
    }
    GROUNDING_CHECK_FILE.write_text(
        json.dumps(grounding_check, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print()
    print("완료 —", GROUNDING_CHECK_FILE)

    return per_combo


if __name__ == "__main__":
    main()
