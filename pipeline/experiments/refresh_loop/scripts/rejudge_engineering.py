"""③' 다시 가른 판정(classify_engineering.py)을 한 회사의 영역 근거에 반영한다 (#341).

판정 파일의 글 가운데 이 회사 것만 본다. 사람이 목록을 보고 고친 판정(--overrides)이 있으면
그것을 쓴다.

- 영역 근거로 붙은 글이 엔지니어링 글이 아니면 영역 근거에서 뺀다. 빠진 근거를 인용한
  제안은 다음 ⑤ 가 ⑦ 과 같은 규칙으로 인용을 줄이거나 바꾼다.
- 기술 글이 아니라고 걸러졌던 글이 엔지니어링 글이면, ③ 과 같은 요약 프롬프트로 Sonnet 5.5
  요약을 받아 이 바퀴의 summaries.json 에 적는다. 다음 ④ 가 9월 기준(0.86 · 0.0032)으로 붙인다.

붙어 있는 글의 요약 문장은 Haiku 것을 그대로 둔다. 카드 인용(quote)이 그 문장과 대조되기 때문이다.

steps_rejudge.json(run_refresh_loop.py --steps)의 첫 칸이 부르는 명령이다. 남기는 것:
    <loop_dir>/summaries.json   다시 붙일 글(④ 입력). 없으면 빈 목록
    <loop_dir>/affected.json    근거를 뺀 조합(reason: not_engineering). ④ 가 더 보탠다
    <loop_dir>/rejudge.json     글마다 판정과 처리
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EVIDENCE_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
PUBLISHED_INDEX = PROJECT_ROOT / "data" / "published" / "index.json"
RUNS_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import summarize_new_articles as summarize

MODEL_NAME = "claude-sonnet-5-5"
FOCUS_VERSION = "refresh-loop-v1-rejudge"


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def published_roles(company: str) -> set[str]:
    for entry in load_json(PUBLISHED_INDEX)["companies"]:
        if entry["name"] == company:
            return {job["slug"] for job in entry["jobs"]}
    return set()


def find_company(areas_doc: list[dict], company: str) -> dict:
    for entry in areas_doc:
        if entry["company"] == company:
            return entry
    raise SystemExit(f"{company}를 찾을 수 없습니다 (areas 파일 확인)")


def decide(judgment: dict, overrides: dict[str, str]) -> str:
    """최종 판정 — 사람이 고친 것이 있으면 그것, 없으면 Sonnet 판정."""
    return overrides.get(judgment["article_id"], judgment["sonnet"])


def remove_evidence(company_entry: dict, remove_ids: set[str], valid_roles: set[str]) -> tuple[int, set[str]]:
    """영역 근거에서 ``remove_ids`` 를 뺀다. (뺀 건수, 영향받은 게시 직무) 를 돌려준다."""
    removed_total = 0
    roles: set[str] = set()
    for area in company_entry["areas"]:
        kept = []
        for ev in area.get("evidence", []):
            if ev["article_id"] not in remove_ids:
                kept.append(ev)
                continue
            removed_total += 1
            roles.update(r for r in ev.get("roles") or [] if r in valid_roles)
            print(f"  {area['id']} {area['area_name']}: 뺌 {ev['article_id']} {ev['title']}")
        area["evidence"] = kept
    company_entry["article_count"] = max(0, company_entry.get("article_count", 0) - removed_total)
    return removed_total, roles


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--judgments", required=True, type=Path, help="classify_engineering.py 결과")
    parser.add_argument("--overrides", type=Path, help="사람이 고친 판정 {article_id: engineering | not_engineering}")
    parser.add_argument("--source-glob", required=True, help="③ 결과(summaries.json)들 — 다시 붙일 글의 원래 레코드")
    parser.add_argument("--collect-run", default=os.getenv("REFRESH_COLLECT_RUN"), help="본문을 읽을 수집 실행")
    parser.add_argument("--company", default=os.getenv("REFRESH_COMPANY"))
    parser.add_argument("--areas-file", default=os.getenv("REFRESH_AREAS_FILE"))
    parser.add_argument("--loop-dir", default=os.getenv("REFRESH_LOOP_DIR"))
    args = parser.parse_args()
    if not (args.collect_run and args.company and args.areas_file and args.loop_dir):
        raise SystemExit("--collect-run · --company · --areas-file · --loop-dir 가 필요합니다")

    loop_dir = PROJECT_ROOT / args.loop_dir
    judgments = [j for j in load_json(PROJECT_ROOT / args.judgments)["judgments"] if j["company"] == args.company]
    overrides = load_json(PROJECT_ROOT / args.overrides) if args.overrides else {}
    summaries = {
        s["article_id"]: s
        for path in sorted(glob.glob(str(PROJECT_ROOT / args.source_glob)))
        for s in load_json(Path(path))
        if s["company"] == args.company
    }
    areas_path = EVIDENCE_DIR / args.areas_file
    areas_doc = load_json(areas_path)
    company_entry = find_company(areas_doc, args.company)
    evidence_ids = {ev["article_id"] for a in company_entry["areas"] for ev in a.get("evidence", [])}

    remove_ids, to_summarize, records = set(), [], []
    for j in judgments:
        final = decide(j, overrides)
        if j["haiku"] == "engineering" and j["article_id"] in evidence_ids and final == "not_engineering":
            action = "removed"
            remove_ids.add(j["article_id"])
        elif j["haiku"] == "not_engineering" and final == "engineering":
            action = "to_attach"
            to_summarize.append(j["article_id"])
        else:
            action = "unchanged"
        records.append({**j, "final": final, "overridden": j["article_id"] in overrides, "action": action})

    usage = {"input_tokens": 0, "output_tokens": 0}
    newly = []
    if to_summarize:
        from anthropic import Anthropic

        summarize.MODEL_NAME = MODEL_NAME
        client = Anthropic()
        articles = {a["article_id"]: a for a in load_json(RUNS_DIR / args.collect_run / "articles.json")}
        targets = [articles[i] for i in to_summarize]
        focus: dict[str, str] = {}
        for start in range(0, len(targets), summarize.BATCH_SIZE):
            results, used = summarize.extract_focus_split(client, targets[start : start + summarize.BATCH_SIZE])
            focus.update({r.article_id: r.engineering_focus for r in results})
            for key in usage:
                usage[key] += used[key]
        for record in records:
            if record["action"] != "to_attach":
                continue
            text = focus[record["article_id"]]
            if summarize.is_no_content(text):
                record["action"] = "summary_no_content"
                continue
            newly.append(
                {
                    **summaries[record["article_id"]],
                    "focus_version": FOCUS_VERSION,
                    "model": MODEL_NAME,
                    "engineering": {"status": "ok", "by": "rejudge"},
                    "engineering_focus": text,
                }
            )

    removed_total, roles = remove_evidence(company_entry, remove_ids, published_roles(args.company))
    if removed_total:
        save_json(areas_path, areas_doc)

    save_json(loop_dir / "summaries.json", newly)
    save_json(loop_dir / "rejudge.json", {"company": args.company, "usage": usage, "articles": records})
    affected_path = loop_dir / "affected.json"
    existing = load_json(affected_path) if affected_path.exists() else []
    merged = {(e["company"], e["role"]): set(e["reasons"]) for e in existing}
    for role in roles:
        merged.setdefault((args.company, role), set()).add("not_engineering")
    save_json(
        affected_path,
        [{"company": c, "role": r, "reasons": sorted(reasons)} for (c, r), reasons in sorted(merged.items())],
    )

    print(f"{args.company}: 근거에서 뺌 {removed_total} · 다시 붙일 글 {len(newly)} · 조합 {sorted(roles)}")
    report_path = os.getenv("REFRESH_STEP_REPORT")
    if report_path:
        save_json(
            Path(report_path),
            {
                "counts": {"judged": len(judgments), "removed": removed_total, "to_attach": len(newly)},
                "tokens": {"input": usage["input_tokens"], "output": usage["output_tokens"], "cache_read": 0},
                "human_touches": len([r for r in records if r["overridden"]]),
                "note": "",
            },
        )


if __name__ == "__main__":
    main()
