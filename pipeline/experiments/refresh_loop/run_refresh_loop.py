"""갱신 루프 한 바퀴를 순서대로 잇는다 — 새 글 → 요약 → 영역 → 제안 → 게시 (#274).

    python pipeline/experiments/refresh_loop/run_refresh_loop.py --company "kt cloud" --use-run final-1010 --ship
    python pipeline/experiments/refresh_loop/run_refresh_loop.py --company "kt cloud" --dry-run

순서는 steps.json 그대로다: ①② 수집 · 검증 → ③ 요약 → ④ 영역 붙이기 → ⑦ 오래된 근거 빼기
→ ⑤ 제안 재생성 → ⑥ 게시 파일 만들기 → ⑧ 본 글 장부 갱신. ⑦ 을 ⑤ 앞에 둔다 — 빠진 뒤의
근거로 제안을 다시 만들어야 한다(#274 C 리뷰).

- 각 단계의 명령은 steps.json 에 있다. 담당이 자기 칸만 채우면 되고, 이 파일은 고치지 않는다
- 명령이 비어 있거나(null) 실패하면 그 자리에서 멈춘다. 뒤 단계는 앞 단계 결과가 입력이고,
  ⑧ 장부는 루프가 끝까지 돈 뒤에만 써야 한다. 멈춘 자리가 곧 "어디까지 이어졌고 다음이 어디인지" 다
- 단계마다 걸린 시간을 재고, 단계 스크립트가 남긴 건수 · 토큰을 모아
  data/research/refresh_loop/<loop_id>/step_report.json · .md 로 쓴다(인포그랩 손 실측 #248 과 같은 항목)
- 토큰 한도(--token-budget, 기본 30만)는 바퀴 전체에 하나다. 앞 단계들이 쓴 토큰을 더해 남은 값을
  REFRESH_TOKEN_BUDGET_LEFT 로 넘기고, 다 쓰면 다음 단계를 시작하지 않는다(budget_exceeded)
- --ship 이면 ⑧ 까지 모두 ok 일 때 마지막 기록을 쓴 뒤 영역 파일 · 게시본 · 이 바퀴 폴더 · 장부를
  한 커밋으로 묶어 push 하고, 이 브랜치의 draft PR 이 없으면 만든다. steps.json 의 단계로 두지 않는
  것은 단계로 두면 그 단계 결과가 기록되기 전에 커밋돼, 마지막 step_report 가 커밋에 빠지기 때문이다

단계 스크립트가 받는 것 (명령의 {자리} 또는 환경변수)

    {python}       이 스크립트를 돌린 파이썬
    {company}      REFRESH_COMPANY      시범 회사 (kt cloud)
    {areas_file}   REFRESH_AREAS_FILE   그 회사가 든 영역 파일 이름 (group1~5_areas.json 중 하나, 실행기가 찾음)
    {collect_run}  REFRESH_COLLECT_RUN  수집 실행 ID — 레코드는 data/work/incremental_collect/runs/<ID>/articles.json
    {loop_dir}     REFRESH_LOOP_DIR     이 바퀴의 결과 폴더 data/research/refresh_loop/<loop_id> (affected.json 도 여기)
                   REFRESH_STEP_REPORT  이 단계가 결과를 남길 JSON 경로 (선택)
                   REFRESH_TOKEN_BUDGET_LEFT  이 바퀴에 남은 토큰 (입력 + 출력 + 캐시 읽기 · 쓰기)

REFRESH_STEP_REPORT 에 남기는 형식 (있는 것만)

    {"counts": {...}, "tokens": {"input": 0, "output": 0, "cache_read": 0, "cache_write": 0}, "human_touches": 0, "note": "..."}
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
AREAS_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
DEFAULT_TOKEN_BUDGET = 300_000
# 웹 앱용 설정 파일을 통째로 불러오면 쓰기 권한 없는 GITHUB_TOKEN 이 섞여 push 가 403 이 된다(#274 첫 실행).
# --ship 의 git · gh 는 이 둘을 빼고 부른다 — gh 는 keyring 의 로그인을 쓴다
GIT_ENV = {k: v for k, v in os.environ.items() if k not in ("GITHUB_TOKEN", "GH_TOKEN")}
TOKEN_KEYS = ("input", "output", "cache_read", "cache_write")
# --ship 이 한 커밋으로 묶는 곳. 원문이 든 data/work 는 Git 제외라 들어가지 않는다
SHIP_PATHS = (
    "data/research/tech_blog_engineering_focus_29",  # ④ ⑦ 이 고친 group*_areas.json
    "data/published",  # ⑥
    "data/research/incremental_collect/seen_articles.json",  # ⑧
    "data/research/refresh_loop/unassigned_pool.json",  # ④ 가 못 붙인 글 대기 목록
)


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


def tokens_used(report: dict) -> int:
    return sum(
        ((s.get("report") or {}).get("tokens") or {}).get(key, 0) or 0
        for s in report["steps"]
        for key in TOKEN_KEYS
    )


def git(*args: str, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=PROJECT_ROOT, check=check, capture_output=True, text=True, env=GIT_ENV)


def find_areas_file(company: str) -> str:
    """그 회사가 든 영역 파일 이름. 영역 파일은 회사별로 group1~5 에 나뉘어 있다."""
    found = []
    for path in sorted(AREAS_DIR.glob("group*_areas.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        entries = doc if isinstance(doc, list) else doc.get("companies", [doc])
        if any(e.get("company") == company for e in entries):
            found.append(path.name)
    if len(found) != 1:
        sys.exit(f"{company} 가 든 영역 파일을 하나로 정하지 못했습니다: {found or '없음'}")
    return found[0]


def ship(report: dict, loop_dir: Path) -> None:
    """마지막 기록까지 쓴 뒤 한 커밋으로 묶어 push 하고, draft PR 이 없으면 만든다. 실패하면 SystemExit."""
    branch = git("rev-parse", "--abbrev-ref", "HEAD").stdout.strip()
    if branch in ("main", "HEAD"):
        sys.exit(f"--ship: 지금 브랜치가 {branch} 입니다. 갱신 루프 결과는 실험 브랜치에만 올립니다")
    paths = [str(loop_dir.relative_to(PROJECT_ROOT))] + [p for p in SHIP_PATHS if (PROJECT_ROOT / p).exists()]
    git("add", "--", *paths)
    if git("diff", "--cached", "--quiet", "--", *paths, check=False).returncode == 0:
        sys.exit("--ship: 커밋할 변경이 없습니다")
    rows = "\n".join(f"- {s['step']} {s['name']}: {s['status']}" for s in report["steps"])
    message = (
        f"experiment: 갱신 루프 한 바퀴 결과 — {report['loop_id']} ({report['company']}) (#274)\n\n"
        f"run_refresh_loop.py --ship 이 만든 커밋. 수집 실행 {report['collect_run']} · "
        f"토큰 {report['tokens_used']:,} / 한도 {report['token_budget']:,}\n\n{rows}\n"
    )
    commit = git("commit", "-m", message, "--", *paths, check=False)
    if commit.returncode != 0:
        sys.exit(f"--ship: 커밋 실패\n{commit.stdout}{commit.stderr}")
    print(f"커밋: {git('rev-parse', '--short', 'HEAD').stdout.strip()} ({len(paths)}곳)")
    push = git("push", "-u", "origin", "HEAD", check=False)
    if push.returncode != 0:
        sys.exit(f"--ship: push 실패 — 커밋은 로컬에 있습니다. 원격을 받아 합친 뒤 git push 하세요\n{push.stderr}")
    print(f"push: origin/{branch}")
    view = subprocess.run(
        ["gh", "pr", "view", "--json", "url", "-q", ".url"], cwd=PROJECT_ROOT, capture_output=True, text=True, env=GIT_ENV
    )
    if view.returncode == 0 and view.stdout.strip():
        print(f"PR(이미 있음): {view.stdout.strip()} — push 로 preview 가 다시 뜹니다")
        return
    body = (
        "#274 갱신 루프 한 바퀴 결과입니다. `run_refresh_loop.py --ship` 이 만들었습니다. "
        "**main 에 머지하지 않습니다** — 발표 숫자는 #240 공식 숫자만 씁니다.\n\n"
        f"단계 기록: `{paths[0]}/step_report.md`\n\n{render_markdown(report)}\n"
        "🤖 Generated with [Claude Code](https://claude.com/claude-code)\n"
    )
    create = subprocess.run(
        ["gh", "pr", "create", "--draft", "--base", "main",
         "--title", f"experiment: 갱신 루프 한 바퀴 — {report['company']} (#274)", "--body", body],
        cwd=PROJECT_ROOT, capture_output=True, text=True, env=GIT_ENV,
    )
    if create.returncode != 0:
        sys.exit(f"--ship: push 는 됐고 draft PR 만들기에 실패했습니다\n{create.stderr}")
    print(f"draft PR: {create.stdout.strip()} — preview 는 vercel-deploy.yml 이 자동으로 띄웁니다")


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def render_markdown(report: dict) -> str:
    lines = [
        f"# 갱신 루프 한 바퀴 — {report['loop_id']}",
        "",
        f"회사 {report['company']} · 수집 실행 `{report['collect_run']}` · "
        f"{report['started_at']} ~ {report.get('finished_at') or '-'} · 결과 **{report['status']}**",
        "",
        f"토큰 합계 **{report.get('tokens_used', 0):,}** / 한도 {report.get('token_budget', 0):,} "
        "(입력 + 출력 + 캐시 읽기 · 쓰기)",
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
    if report.get("ship"):
        lines += ["", "커밋 · push · draft PR 은 이 기록을 쓴 뒤 `--ship` 이 했습니다(사람 손 0)."]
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
    parser.add_argument("--token-budget", type=int, default=DEFAULT_TOKEN_BUDGET, help="바퀴 전체의 토큰 한도 (기본 30만)")
    parser.add_argument("--ship", action="store_true", help="끝까지 ok 면 결과를 한 커밋으로 push 하고 draft PR 을 연다")
    args = parser.parse_args()

    started = datetime.now(timezone.utc)
    loop_id = args.loop_id or started.strftime("%Y%m%d-%H%M")
    collect_run = args.use_run or loop_id
    loop_dir = RESEARCH_DIR / loop_id
    steps = json.loads(args.steps.read_text(encoding="utf-8"))

    if args.use_run and not (COLLECT_WORK_DIR / args.use_run / "articles.json").exists():
        sys.exit(f"수집 실행 {args.use_run} 의 레코드가 없습니다: {COLLECT_WORK_DIR / args.use_run}")

    areas_file = find_areas_file(args.company)
    values = {
        "python": sys.executable,
        "company": args.company,
        "areas_file": areas_file,
        "collect_run": collect_run,
        "loop_dir": str(loop_dir.relative_to(PROJECT_ROOT)),
    }
    env = {
        **os.environ,
        "REFRESH_COMPANY": args.company,
        "REFRESH_AREAS_FILE": areas_file,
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
        "token_budget": args.token_budget,
        "tokens_used": 0,
        "ship": args.ship and not args.dry_run,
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

        left = args.token_budget - tokens_used(report)
        if left <= 0:
            entry["status"] = status = "budget_exceeded"
            print(f"[{step['step']} {step['name']}] 토큰 한도 {args.token_budget:,} 를 다 써서 시작하지 않습니다")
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
        result = subprocess.run(
            command,
            cwd=PROJECT_ROOT,
            env={**env, "REFRESH_STEP_REPORT": str(step_report), "REFRESH_TOKEN_BUDGET_LEFT": str(left)},
        )
        entry["seconds"] = round(time.monotonic() - t0, 1)
        entry["ended_at"] = now()
        entry["returncode"] = result.returncode
        if step_report.exists():
            entry["report"] = json.loads(step_report.read_text(encoding="utf-8"))
        report["tokens_used"] = tokens_used(report)
        if result.returncode != 0:
            entry["status"] = status = "failed"
            print(f"[{step['step']} {step['name']}] 실패 (종료 코드 {result.returncode}) — 여기서 멈춥니다")
        else:
            entry["status"] = "ok"
        if not args.dry_run:
            save_json(loop_dir / "step_report.json", report)  # 단계마다 남겨, 중간에 끊겨도 어디까지 왔는지 보인다

    report["finished_at"] = now()
    report["status"] = "dry_run" if args.dry_run else ("completed" if status == "ok" else status)
    report["ship"] = report["ship"] and status == "ok"
    print()
    print(render_markdown(report))
    if not args.dry_run:
        save_json(loop_dir / "step_report.json", report)
        (loop_dir / "step_report.md").write_text(render_markdown(report), encoding="utf-8")
        print(f"저장: {(loop_dir / 'step_report.md').relative_to(PROJECT_ROOT)}")
    if status != "ok":
        if args.ship:
            print("--ship: 끝까지 ok 가 아니어서 커밋 · push 하지 않았습니다")
        sys.exit(1)
    if report["ship"]:
        ship(report, loop_dir)


if __name__ == "__main__":
    main()
