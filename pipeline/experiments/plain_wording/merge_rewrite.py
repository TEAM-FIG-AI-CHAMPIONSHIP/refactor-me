"""다시 쓴 문구를 게시본 위에 덮고 검사합니다(#252). API 를 부르지 않습니다.

다시 쓰기 자체는 Claude Code 세션에서 사람이 지켜보며 합니다. 이 스크립트는
그 결과(문구 필드만 담은 파일)를 받아

1. 게시본 카드 위에 **문구 필드만** 덮고 — `id` · `generatedAt` ·
   `evidenceIds` · 경험 항목은 원문 그대로 옮겨 담습니다
2. `wording_checks.py` 로 오류 · 경고를 내고
3. ``--apply`` 를 주면 오류가 없는 조합만 ``data/published`` 에 씁니다.

입력: ``data/work/plain_wording/{run}/{회사}__{직무}.wording.json``

    {"new": [{"id", "title", "body", "steps"}],
     "deepen": [{"id", "from", "to", "body", "steps"}]}

사용법:
  pipeline/.venv/bin/python pipeline/experiments/plain_wording/merge_rewrite.py --run refresh-1020 \\
      --init --only kt-cloud/backend line-plus/data-ai    # 게시본에서 다시 쓸 틀을 만듭니다
  pipeline/.venv/bin/python pipeline/experiments/plain_wording/merge_rewrite.py --run sample-1
  pipeline/.venv/bin/python pipeline/experiments/plain_wording/merge_rewrite.py --run sample-1 --apply
  pipeline/.venv/bin/python pipeline/experiments/plain_wording/merge_rewrite.py --run all \\
      --only toss/frontend kurly/backend -v

``run_backfill_suggestion_ids.py`` 는 돌리지 않습니다 — 다시 쓴 카드의 `id` 는
바뀐 문구의 해시가 아닙니다(#252). 그 스크립트는 해시 모양 `id` 를 건드리지 않게
막아 두었습니다.

"오류 0" 은 영문 낱말 · 숫자만 본 결과입니다. 한국어 내용은 README 의 "사람이
확인할 것" 대로 따로 봅니다.
"""

from __future__ import annotations

import argparse
import copy
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from wording_checks import check_analysis, has_errors  # noqa: E402

from career_compass_pipeline.suggestion_wording import (
    analysis_wording_problems,
    strip_trailing_period,
)

ROOT = Path(__file__).resolve().parents[3]
PUBLISHED = ROOT / "data" / "published"
WORK = ROOT / "data" / "work" / "plain_wording"

FIELDS = {"new": ("title", "body", "steps"), "deepen": ("from", "to", "body", "steps")}


def merge(before: dict, wording: dict) -> tuple[dict, list[str]]:
    """문구 필드만 덮은 게시본과, 다시 쓰기 파일이 빠뜨린 것.

    카드나 필드를 빠뜨리면 그 자리는 원문이 남아 전후가 같아지므로 검사가 아무
    것도 내지 않습니다. 그래서 여기서 따로 셉니다 — 여럿이 나눠 쓸 때 빠뜨리기
    쉽습니다.
    """
    after = copy.deepcopy(before)
    missing: list[str] = []
    for kind, fields in FIELDS.items():
        by_id = {c["id"]: c for c in wording.get(kind, [])}
        for s in after["suggestions"][kind]:
            c = by_id.pop(s["id"], None)
            if c is None:
                missing.append(f"{kind} 카드를 다시 쓰지 않음: {s['id']}")
                continue
            for f in fields:
                if f in c:
                    s[f] = c[f]
                else:
                    missing.append(f"{kind} 카드에 필드가 없음: {s['id']}.{f}")
        if by_id:  # 게시본에 없는 id — 순서 비교에서 오류가 나게 붙입니다
            after["suggestions"][kind] += [{"id": i} for i in by_id]
    return after, missing


def dump(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def skeleton(published: dict) -> dict:
    """다시 쓸 틀 — 게시본의 문구 필드를 그대로 옮기고, steps 끝 마침표만 뗍니다.

    다시 쓰는 사람은 title · from · to 만 고칩니다. 이미 기준에 맞는 카드(앞서 다시 쓴
    카드)는 그대로 두면 전후가 같아 검사가 아무것도 내지 않습니다.
    """
    out: dict = {}
    for kind, fields in FIELDS.items():
        out[kind] = [
            {"id": s["id"], **{f: s[f] for f in fields if f != "steps"},
             "steps": [strip_trailing_period(step) for step in s["steps"]]}
            for s in published["suggestions"][kind]
        ]
    return out


def init(run_dir: Path, combos: list[str]) -> None:
    """``--only`` 조합의 틀을 씁니다. 이미 있는 파일은 덮어쓰지 않습니다."""
    run_dir.mkdir(parents=True, exist_ok=True)
    for combo in combos:
        company, role = combo.split("/")
        path = run_dir / f"{company}__{role}.wording.json"
        if path.exists():
            print(f"  있음(그대로 둠): {path.relative_to(ROOT)}")
            continue
        published = json.loads((PUBLISHED / company / f"{role}.json").read_text(encoding="utf-8"))
        path.write_text(dump(skeleton(published)), encoding="utf-8")
        print(f"  틀을 씀: {path.relative_to(ROOT)}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--run", required=True)
    parser.add_argument("--apply", action="store_true", help="오류 없는 조합을 게시본에 씁니다")
    parser.add_argument(
        "--init", action="store_true", help="--only 조합의 다시 쓸 틀을 게시본에서 만듭니다"
    )
    parser.add_argument("-v", "--verbose", action="store_true", help="경고를 카드별로 보입니다")
    parser.add_argument(
        "--only", nargs="+", metavar="회사/직무", help="이 조합만 봅니다(여럿이 나눠 쓸 때)"
    )
    args = parser.parse_args()

    run_dir = WORK / args.run
    if args.init:
        if not args.only:
            raise SystemExit("--init 은 --only 로 조합을 적어야 합니다")
        init(run_dir, args.only)
        return
    files = sorted(run_dir.glob("*.wording.json"))
    if args.only:
        wanted = {combo.replace("/", "__") for combo in args.only}
        names = {f.name.removesuffix(".wording.json") for f in files}
        # 하나라도 못 찾으면 멈춥니다. 오타 난 조합을 건너뛰고 나머지만 쓰면 다
        # 처리된 줄 압니다.
        if unknown := sorted(wanted - names):
            shown = ", ".join(name.replace("__", "/") for name in unknown)
            raise SystemExit(f"{run_dir.relative_to(ROOT)} 에 이 조합의 파일이 없습니다: {shown}")
        files = [f for f in files if f.name.removesuffix(".wording.json") in wanted]
    if not files:
        raise SystemExit(f"{run_dir.relative_to(ROOT)} 에 *.wording.json 이 없습니다")

    failed = 0
    for path in files:
        company, role = path.name.removesuffix(".wording.json").split("__")
        target = PUBLISHED / company / f"{role}.json"
        before = json.loads(target.read_text(encoding="utf-8"))
        after, missing = merge(before, json.loads(path.read_text(encoding="utf-8")))
        report = check_analysis(before, after)
        report["errors"] += missing
        # 게시 검사(``suggestion_wording``)가 오류로 보는 것은 여기서도 오류입니다. 다시 쓰기
        # 검사에서는 끝맺음이 경고라, 이것이 없으면 `…비교한다` 가 게시본에 써지고 게시본
        # 테스트가 그 뒤에 깨집니다(#334 리뷰).
        report["errors"] += [f"게시 기준: {m}" for m in analysis_wording_problems(after)]
        (run_dir / f"{company}__{role}.report.json").write_text(dump(report), encoding="utf-8")

        cards = report["cards"].values()
        errors = report["errors"] + [e for c in cards for e in c["errors"]]
        warnings = len(report["warnings"]) + sum(len(c["warnings"]) for c in cards)
        moved = sum(len(c["moved"]) for c in cards)
        mark = "✗" if has_errors(report) else "✓"
        print(f"{mark} {company}/{role}: 오류 {len(errors)} · 경고 {warnings} · 구현 목표에 맡김 {moved}")
        for e in report["errors"]:
            print(f"    ! {e}")
        if args.verbose:
            for w in report["warnings"]:
                print(f"    · {w}")
        for card_id, r in report["cards"].items():
            for e in r["errors"]:
                print(f"    ! {card_id}: {e}")
            if args.verbose:
                for w in r["warnings"]:
                    print(f"    · {card_id}: {w}")
                if r["moved"]:
                    print(f"    → {card_id}: 구현 목표에 맡김 {r['moved']}")

        if has_errors(report):
            failed += 1
        elif args.apply:
            target.write_text(dump(after), encoding="utf-8")

    if args.apply:
        print(f"게시본에 씀: {len(files) - failed}개 · 오류로 건너뜀: {failed}개")
    # 나눠 돌리거나 셸 반복문으로 돌릴 때 실패를 알 수 있게 합니다.
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
