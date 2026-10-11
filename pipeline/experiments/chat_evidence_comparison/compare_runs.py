"""같은 프롬프트를 두 번 돌린 채팅 답이 얼마나 같은지 본다 (#248 재현성).

  python pipeline/experiments/chat_evidence_comparison/compare_runs.py            # run1 vs run2

두 번 다 답이 있는 조합만 비교한다.
  - 근거 글 겹침: 두 실행이 고른 URL 의 Jaccard
  - 판정 유지: 두 실행에 모두 나온 글의 판정(확인 · 탈락 · 모름)이 같은 비율
  - 실행별 확인 수와 영역 이름

입력: data/research/chat_evidence_comparison/scores.json · scores_<run>.json
출력: data/research/chat_evidence_comparison/reproducibility.md
"""

import argparse
import json
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
OUT_DIR = PROJECT_ROOT / "data" / "research" / "chat_evidence_comparison"
RESPONSES_DIR = PROJECT_ROOT / "data" / "work" / "chat_evidence_comparison" / "responses"


def load(run: str) -> dict:
    name = "scores.json" if run == "run1" else f"scores_{run}.json"
    result = json.loads((OUT_DIR / name).read_text())
    return {c["combo"]: c["chat"] for c in result["combos"] if "chat" in c}


def area_labels(run: str, combo: str) -> list[str]:
    directory = RESPONSES_DIR if run == "run1" else RESPONSES_DIR / run
    path = directory / f"{combo.replace('/', '__')}.json"
    return [a["label"] for a in json.loads(path.read_text()).get("areas") or []]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--a", default="run1")
    parser.add_argument("--b", default="run2")
    args = parser.parse_args()
    first, second = load(args.a), load(args.b)
    meta_path = RESPONSES_DIR / "_meta.json"
    runs = json.loads(meta_path.read_text()).get("runs", {}) if meta_path.exists() else {}

    lines = [
        f"# 채팅 재현성 — {args.a} vs {args.b} (#248)",
        "",
        "같은 프롬프트 · 같은 모델 · 새 채팅으로 두 번 돌린 결과.",
        "",
        "| 조합 | 근거 글 겹침 (Jaccard) | 판정 유지 | 확인 (1차 → 2차) | 2차 실행 시간 |",
        "|---|---:|---:|---:|---|",
    ]
    details = []
    for combo in sorted(set(first) & set(second)):
        a = {e["url"]: e["verdict"] for e in first[combo]["evidence"]}
        b = {e["url"]: e["verdict"] for e in second[combo]["evidence"]}
        shared = set(a) & set(b)
        jaccard = len(shared) / len(set(a) | set(b)) if a or b else 0.0
        kept = sum(a[u] == b[u] for u in shared)
        key = combo.replace("/", "__")
        duration = runs.get(f"{args.b}/{key}", {}).get("duration", "")
        lines.append(
            f"| `{combo}` | {jaccard:.2f} ({len(shared)}/{len(set(a) | set(b))}) | {kept}/{len(shared)} | "
            f"{first[combo]['summary']['confirmed']} → {second[combo]['summary']['confirmed']} | {duration} |"
        )
        details += [
            f"### `{combo}`",
            "",
            f"- {args.a} 영역: " + " · ".join(area_labels(args.a, combo)),
            f"- {args.b} 영역: " + " · ".join(area_labels(args.b, combo)),
            "",
        ]
    lines += ["", "## 영역 이름", "", *details]
    out = OUT_DIR / "reproducibility.md"
    out.write_text("\n".join(lines))
    print(out.read_text())


if __name__ == "__main__":
    main()
