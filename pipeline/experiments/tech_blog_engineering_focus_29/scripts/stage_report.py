"""검증 단계별로 몇 건을 왜 걸렀는지 하나로 묶는다 (#241 완료 기준 마지막 항목).

지금까지 B가 돌린 세 가지 체크 — 요약↔원문 근거(`validate_published_evidence.py`),
404(`check_dead_links.py`), 12개월 신선도(`check_freshness.py`) — 는 각자
따로 실행되고 따로 보고됐다. 세 체크는 순서가 있는 필터 체인이 아니라
**게시본 740건 전체에 독립적으로 적용되는 검사**라서, 한 글이 "어느 단계에서
왜 빠졌는지"를 한 번에 보려면 article_id로 세 결과를 합쳐야 한다. 이 스크립트가
그 합치는 일을 한다 — 새로 뭘 재는 게 아니라 이미 커밋된 세 결과(각각
`grounding_check.json` · `dead_link_check.json` · `freshness_check.json`)만
읽어서 묶는다.

이 스크립트는 원문(`data/work`, 사람마다 로컬 커버리지가 다름)을 전혀
읽지 않는다 — 셋 다 article_id 단위 판정만 커밋돼 있어서다. 원문이
740건 전부 있어야 돌아가는 건 `validate_published_evidence.py`(이
스크립트가 읽는 `grounding_check.json`을 만드는 쪽) 하나뿐이다
(ehlung·meteorqz6 리뷰, PR #262 — C처럼 원문 일부만 있는 사람도 이
스크립트는 그대로 재현할 수 있어야 한다).

추가로, 세 체크를 **동시에 전부 통과**하는 글이 몇 건인지는 지금까지 어디에도
없던 숫자라 여기서 처음 낸다 — "원문이 있고, 한국어로 측정 가능하고, 근거가
확인되고, 죽은 링크가 아니고, window 안에 있는" 글.

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/stage_report.py
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
RESEARCH_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
GROUNDING_FILE = RESEARCH_DIR / "grounding_check.json"
DEAD_LINK_FILE = RESEARCH_DIR / "dead_link_check.json"
FRESHNESS_FILE = RESEARCH_DIR / "freshness_check.json"
OUTPUT_FILE = RESEARCH_DIR / "stage_report.json"


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> None:
    grounding = load_json(GROUNDING_FILE)
    total = len(grounding)

    dead_link = load_json(DEAD_LINK_FILE)
    freshness_raw = load_json(FRESHNESS_FILE)
    as_of = freshness_raw["as_of"]
    freshness = freshness_raw["results"]

    # 세 체크가 전부 본 article_id 집합이 같은지 먼저 확인한다 — 다르면
    # 합친 숫자 자체가 틀릴 수 있다.
    assert set(dead_link) == set(grounding), "dead_link_check.json과 grounding_check.json 대상 글 목록이 다름"
    assert set(freshness) == set(grounding), "freshness_check.json과 grounding_check.json 대상 글 목록이 다름"

    # ── 1단계: 원문 확보 ──────────────────────────────────────────────────
    no_original = sum(1 for v in grounding.values() if v["reason"] == "no_original")
    has_original = total - no_original

    # ── 2단계: 요약이 있고 한국어로 측정 가능 (원문 확보된 것 중) ───────────
    # `validate_combo()`가 내는 unknown 이유 중 no_focus(요약 없음)·
    # non_korean(비한국어 원문) 둘 다 "측정 못 함"이다. 지금 데이터엔
    # no_focus가 0건이지만, 하나라도 생기면 이걸 빼먹은 계산은 3단계
    # assert가 메시지 없이 조용히 깨진다(DaeunSon 리뷰, PR #262).
    no_focus = sum(1 for v in grounding.values() if v["reason"] == "no_focus")
    non_korean = sum(1 for v in grounding.values() if v["reason"] == "non_korean")
    measurable = has_original - no_focus - non_korean  # == pass + fail

    # ── 3단계: 요약↔원문 근거 측정 (측정 가능한 것 중) ──────────────────────
    grounding_pass = sum(1 for v in grounding.values() if v["status"] == "pass")
    grounding_fail = sum(1 for v in grounding.values() if v["status"] == "fail")
    assert grounding_pass + grounding_fail == measurable, (
        f"측정가능 {measurable}건과 pass+fail {grounding_pass + grounding_fail}건이 다름 — "
        "grounding_check.json의 unknown 이유 중 2단계 계산에서 빠진 게 있는지 확인"
    )

    # ── 별도 체크 1: 404 (740건 전체, 그라운딩과 독립) ──────────────────────
    dead_counts = Counter(r["status"] for r in dead_link.values())

    # ── 별도 체크 2: 12개월 신선도 — window 기준 (740건 전체) ───────────────
    window_counts = Counter(r["window_status"] for r in freshness.values())
    today_counts = Counter(r["status"] for r in freshness.values())

    # ── 종합: 다섯 조건을 전부 만족하는 글 ───────────────────────────────────
    # 원문 있음 + 한국어로 측정 가능 + 근거 확인(pass) + 안 죽음(gone 아님) + window 안
    #
    # 주의: 이 숫자는 "탈락률"이 아니다. 각 체크의 unknown(모름)도 여기서는
    # 통과로 안 치므로, 다섯 조건 중 하나라도 unknown이면 전부_통과에서
    # 빠진다 — 그래서 아래 exclusion_reasons에는 fail보다 unknown이 훨씬
    # 많다. "확실히 문제 있음"과 "아직 확인 안 됨"을 구분해서 본다.
    all_pass = 0
    exclusion_reasons: Counter[str] = Counter()
    for article_id, v in grounding.items():
        status, reason = v["status"], v["reason"]
        reasons_here = []
        if status == "fail":
            reasons_here.append("grounding_fail")
        elif status == "unknown":
            reasons_here.append(f"grounding_unknown_{reason}")
        if dead_link[article_id]["status"] == "gone":
            reasons_here.append("dead_gone")
        ws = freshness[article_id]["window_status"]
        if ws == "fail":
            reasons_here.append("freshness_window_fail")
        elif ws == "unknown":
            reasons_here.append("freshness_window_unknown")

        if not reasons_here:
            all_pass += 1
        else:
            for r in reasons_here:
                exclusion_reasons[r] += 1

    # 종합은 window 기준을 쓴다 — "수집 규칙이 지켜졌나"는 재실행 시점에
    # 안 바뀌는 질문이라서다. #240 완료 기준 문장("12개월이 지난 글은
    # 근거에서 뺀다")만 보면 오늘 기준을 먼저 떠올릴 수 있어서, 같은
    # 조건을 오늘 기준으로 바꾸면 몇 건인지 비교용으로 같이 낸다
    # (meteorqz6 리뷰, PR #262).
    all_pass_today = sum(
        1
        for article_id, v in grounding.items()
        if v["status"] == "pass"
        and dead_link[article_id]["status"] != "gone"
        and freshness[article_id]["status"] == "pass"
    )

    report = {
        "total_unique_evidence": total,
        "stage_1_원문확보": {"확보": has_original, "no_original": no_original},
        "stage_2_측정가능": {"측정가능": measurable, "no_focus": no_focus, "non_korean": non_korean},
        "stage_3_근거측정": {"pass": grounding_pass, "fail": grounding_fail},
        "check_404": dict(dead_counts),
        "check_신선도_오늘기준": dict(today_counts),
        "check_신선도_window기준": dict(window_counts),
        "전부_통과": all_pass,
        "전부_통과_제외_이유": dict(exclusion_reasons),
        "전부_통과_오늘기준_비교용": all_pass_today,
    }

    OUTPUT_FILE.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def pct(n: int, d: int) -> str:
        return f"{n/d*100:.1f}%" if d else "N/A"

    print(f"게시본 고유 blog evidence: {total}건")
    print()
    print("[1단계] 원문 확보")
    print(f"  확보 {has_original} · no_original {no_original}")
    print()
    print(f"[2단계] 요약 있고 한국어로 측정 가능 (확보된 {has_original}건 중)")
    print(f"  측정가능 {measurable} · no_focus {no_focus} · non_korean {non_korean}")
    print()
    print(f"[3단계] 요약↔원문 근거 측정 (측정 가능한 {measurable}건 중)")
    print(f"  pass {grounding_pass} · fail {grounding_fail}  (대표 비율 {pct(grounding_pass, measurable)})")
    print()
    print(f"[404 체크] {total}건 전체")
    print(f"  {dict(dead_counts)}")
    print()
    print(f"[신선도 · window 기준] {total}건 전체")
    print(f"  {dict(window_counts)}  (대표 비율 {pct(window_counts['pass'], window_counts['pass']+window_counts['fail'])})")
    print()
    print(f"[신선도 · as_of={as_of} 기준] {total}건 전체")
    print(f"  {dict(today_counts)}  (대표 비율 {pct(today_counts['pass'], today_counts['pass']+today_counts['fail'])})")
    print()
    print(f"[종합 · window 기준] 다섯 조건(원문·한국어·근거pass·안죽음·window안) 전부 만족: {all_pass}/{total} ({pct(all_pass, total)})")
    print(f"  제외 이유(중복 집계 — 한 글이 여러 이유로 빠질 수 있음): {dict(exclusion_reasons)}")
    print(f"  (비교용) 신선도를 오늘 기준으로 바꾸면: {all_pass_today}/{total} ({pct(all_pass_today, total)})")
    print()
    print("완료 —", OUTPUT_FILE)


if __name__ == "__main__":
    main()
