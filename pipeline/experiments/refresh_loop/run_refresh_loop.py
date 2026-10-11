"""갱신 루프 한 바퀴를 순서대로 잇는다 — 새 글 → 요약 → 영역 → 제안 → 게시 (#274).

    python pipeline/experiments/refresh_loop/run_refresh_loop.py --company "kt cloud" --use-run final-1010
    python pipeline/experiments/refresh_loop/run_refresh_loop.py --company "kt cloud" --dry-run

순서는 steps.json 그대로다: ①② 수집 · 검증 → ③ 요약 → ④ 영역 붙이기 → ⑦ 오래된 근거 빼기
→ ⑤ 제안 재생성 → ⑥ 게시 · PR → ⑧ 본 글 장부 갱신. ⑦ 을 ⑤ 앞에 둔다 — 빠진 뒤의
근거로 제안을 다시 만들어야 한다(#274 C 리뷰).

- 각 단계의 명령은 steps.json 에 있다. 담당이 자기 칸만 채우면 되고, 이 파일은 고치지 않는다
- 명령이 비어 있거나(null) 실패하면 그 자리에서 멈춘다. 뒤 단계는 앞 단계 결과가 입력이고,
  ⑧ 장부는 루프가 끝까지 돈 뒤에만 써야 한다. 멈춘 자리가 곧 "어디까지 이어졌고 다음이 어디인지" 다
- 단계마다 걸린 시간을 재고, 단계 스크립트가 남긴 건수 · 토큰을 모아
  data/research/refresh_loop/<loop_id>/step_report.json · .md 로 쓴다(인포그랩 손 실측 #248 과 같은 항목)

단계 스크립트가 받는 것 (명령의 {자리} 또는 환경변수)

    {python}       이 스크립트를 돌린 파이썬
    {company}      REFRESH_COMPANY      시범 회사 (kt cloud)
    {collect_run}  REFRESH_COLLECT_RUN  수집 실행 ID — 레코드는 data/work/incremental_collect/runs/<ID>/articles.json
    {loop_dir}     REFRESH_LOOP_DIR     이 바퀴의 결과 폴더 data/research/refresh_loop/<loop_id> (affected.json 도 여기)
                   REFRESH_STEP_REPORT  이 단계가 결과를 남길 JSON 경로 (선택)

REFRESH_STEP_REPORT 에 남기는 형식 (있는 것만)

    {"counts": {...}, "tokens": {"input": 0, "output": 0, "cache_read": 0}, "human_touches": 0, "note": "..."}
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
STEPS_FILE = Path(__file__).with_name("steps.json")
RESEARCH_DIR = PROJECT_ROOT / "data" / "research" / "refresh_loop"
COLLECT_WORK_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def used_run_counts(run_id: str, company: str) -> dict:
    """이미 있는 수집 실행에서 이 회사의 건수 — ①② 를 다시 돌리지 않아도 표가 "수집 N건" 부터 시작하게."""
    run = json.loads((COLLECT_WORK_DIR / run_id / "report.json").read_text(encoding="utf-8"))
    found = next((c for c in run["companies"] if c["company"] == company), None)
    if not found:
        return {}
    validation = found.get("validation", {})
    return {
        **found.get("counts", {}),
        **{f"validation_{k}": validation.get(k, 0) for k in ("pass", "fail", "unknown")},
    }


def fill(part: str, values: dict[str, str]) -> str:
    """정해진 {자리}만 바꾼다. str.format 은 명령 안의 다른 중괄호(인라인 파이썬의 dict 등)에서 깨진다."""
    for key, value in values.items():
        part = part.replace("{" + key + "}", value)
    return part


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def render_markdown(report: dict) -> str:
    lines = [
        f"# 갱신 루프 한 바퀴 — {report['loop_id']}",
        "",
        f"회사 {report['company']} · 수집 실행 `{report['collect_run']}` · "
        f"{report['started_at']} ~ {report.get('finished_at') or '-'} · 결과 **{report['status']}**",
        "",
        "| 단계 | 할 일 | 담당 | 결과 | 시간(초) | 입력 토큰 | 출력 토큰 | 사람 손 | 건수 · 비고 |",
        "|---|---|---|---|---:|---:|---:|---:|---|",
    ]
    for s in report["steps"]:
        r = s.get("report") or {}
        tokens = r.get("tokens") or {}
        counts = r.get("counts")
        detail = ", ".join(f"{k} {v}" for k, v in counts.items() if not isinstance(v, (dict, list))) if counts else ""
        if r.get("note"):
            detail = f"{detail} · {r['note']}" if detail else r["note"]
        lines.append(
            f"| {s['step']} | {s['name']} | {s['owner']} | {s['status']} | {s.get('seconds', '')} | "
            f"{tokens.get('input', '')} | {tokens.get('output', '')} | {r.get('human_touches', '')} | {detail} |"
        )
    stopped = next((s for s in report["steps"] if s["status"] not in ("ok", "skipped")), None)
    if stopped:
        lines += ["", f"**멈춘 곳: {stopped['step']} {stopped['name']} ({stopped['status']})** — 이 단계부터 다음."]
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--company", default="kt cloud", help="시범 회사 (기본 kt cloud)")
    parser.add_argument("--loop-id", help="이 바퀴의 이름 (기본: 실행 시각)")
    parser.add_argument(
        "--use-run",
        help="①② 를 다시 돌리지 않고 이 수집 실행의 레코드를 쓴다 (예: final-1010 — 공식 숫자를 다시 돌리지 않기 위해)",
    )
    parser.add_argument("--from", dest="start", help="이 단계부터 (key 또는 번호, 예: attach · ④)")
    parser.add_argument("--dry-run", action="store_true", help="명령만 보이고 실행하지 않는다")
    parser.add_argument("--steps", type=Path, default=STEPS_FILE, help="단계 정의 파일 (기본 steps.json, 시험용)")
    args = parser.parse_args()

    started = datetime.now(timezone.utc)
    loop_id = args.loop_id or started.strftime("%Y%m%d-%H%M")
    collect_run = args.use_run or loop_id
    loop_dir = RESEARCH_DIR / loop_id
    steps = json.loads(args.steps.read_text(encoding="utf-8"))

    if args.use_run and not (COLLECT_WORK_DIR / args.use_run / "articles.json").exists():
        sys.exit(f"수집 실행 {args.use_run} 의 레코드가 없습니다: {COLLECT_WORK_DIR / args.use_run}")

    values = {
        "python": sys.executable,
        "company": args.company,
        "collect_run": collect_run,
        "loop_dir": str(loop_dir.relative_to(PROJECT_ROOT)),
    }
    env = {
        **os.environ,
        "REFRESH_COMPANY": args.company,
        "REFRESH_COLLECT_RUN": collect_run,
        "REFRESH_LOOP_DIR": values["loop_dir"],
    }

    report = {
        "loop_id": loop_id,
        "company": args.company,
        "collect_run": collect_run,
        "started_at": started.isoformat(timespec="seconds"),
        "finished_at": None,
        "status": "running",
        "steps": [],
    }
    reached_start = args.start is None
    status = "ok"
    for index, step in enumerate(steps, start=1):
        entry = {k: step[k] for k in ("key", "step", "name", "owner")}
        report["steps"].append(entry)
        if not reached_start and args.start in (step["key"], step["step"]):
            reached_start = True
        if status != "ok":
            entry["status"] = "not_run"
            continue
        if step["key"] == "collect" and args.use_run:
            entry["status"] = "skipped"
            entry["report"] = {"counts": used_run_counts(args.use_run, args.company), "note": f"수집 실행 {args.use_run} 사용"}
            continue
        if not reached_start:
            entry["status"] = "skipped"
            entry["report"] = {"note": "--from 이전"}
            continue
        if not step.get("command"):
            entry["status"] = status = "not_ready"
            print(f"[{step['step']} {step['name']}] 명령이 아직 없습니다 ({step['owner']} 담당) — 여기서 멈춥니다")
            continue

        command = [fill(part, values) for part in step["command"]]
        entry["command"] = command
        step_report = loop_dir / "steps" / f"{index:02d}-{step['key']}.json"
        print(f"\n[{step['step']} {step['name']}] {' '.join(command)}", flush=True)
        if args.dry_run:
            entry["status"] = "dry_run"
            continue

        step_report.parent.mkdir(parents=True, exist_ok=True)
        step_report.unlink(missing_ok=True)
        entry["started_at"] = now()
        t0 = time.monotonic()
        result = subprocess.run(command, cwd=PROJECT_ROOT, env={**env, "REFRESH_STEP_REPORT": str(step_report)})
        entry["seconds"] = round(time.monotonic() - t0, 1)
        entry["ended_at"] = now()
        entry["returncode"] = result.returncode
        if step_report.exists():
            entry["report"] = json.loads(step_report.read_text(encoding="utf-8"))
        if result.returncode != 0:
            entry["status"] = status = "failed"
            print(f"[{step['step']} {step['name']}] 실패 (종료 코드 {result.returncode}) — 여기서 멈춥니다")
        else:
            entry["status"] = "ok"
        if not args.dry_run:
            save_json(loop_dir / "step_report.json", report)  # 단계마다 남겨, 중간에 끊겨도 어디까지 왔는지 보인다

    report["finished_at"] = now()
    report["status"] = "dry_run" if args.dry_run else ("completed" if status == "ok" else status)
    print()
    print(render_markdown(report))
    if not args.dry_run:
        save_json(loop_dir / "step_report.json", report)
        (loop_dir / "step_report.md").write_text(render_markdown(report), encoding="utf-8")
        print(f"저장: {(loop_dir / 'step_report.md').relative_to(PROJECT_ROOT)}")
    if status != "ok":
        sys.exit(1)


if __name__ == "__main__":
    main()
