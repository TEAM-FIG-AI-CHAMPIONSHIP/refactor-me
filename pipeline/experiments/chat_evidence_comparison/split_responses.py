"""채팅 답을 한 파일에 모아 붙여넣은 것을 조합별 JSON 으로 나눈다 (#248).

  python pipeline/experiments/chat_evidence_comparison/split_responses.py _all.md
  python pipeline/experiments/chat_evidence_comparison/split_responses.py _all_run2.md --run run2

붙여넣는 형식 — 조합마다 `=== <company>__<job> ===` 한 줄, 그 아래 받은 JSON 그대로.
`시간: 3분 10초` 줄이 있으면 실행 시간으로 기록한다. 마크다운 편집기가 이름의 `_` 를
`\\_` 로 바꿔 저장해도 읽는다.

출력: data/work/chat_evidence_comparison/responses[/<run>]/<company>__<job>.json,
      실행 시각 · 시간은 responses/_meta.json 의 runs 에 쌓는다.
"""

import argparse
import json
import re
from datetime import UTC, datetime
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
RESPONSES_DIR = PROJECT_ROOT / "data" / "work" / "chat_evidence_comparison" / "responses"
HEADER = re.compile(r"^=== (.+?) ===\s*$", re.MULTILINE)
DURATION = re.compile(r"^시간\s*:\s*(.+)$", re.MULTILINE)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", help="responses/ 아래 붙여넣은 파일 이름 (예: _all.md)")
    parser.add_argument("--run", default="run1")
    args = parser.parse_args()

    source = RESPONSES_DIR / args.source
    out_dir = RESPONSES_DIR if args.run == "run1" else RESPONSES_DIR / args.run
    out_dir.mkdir(parents=True, exist_ok=True)
    meta_path = RESPONSES_DIR / "_meta.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    runs = meta.setdefault("runs", {})
    saved_at = datetime.fromtimestamp(source.stat().st_mtime, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

    parts = HEADER.split(source.read_text())
    for name, body in zip(parts[1::2], parts[2::2], strict=True):
        key = name.replace("\\_", "_").strip()
        response = json.loads(body[body.find("{") : body.rfind("}") + 1])
        (out_dir / f"{key}.json").write_text(
            json.dumps(response, ensure_ascii=False, indent=2) + "\n"
        )
        duration = DURATION.search(body)
        run_key = key if args.run == "run1" else f"{args.run}/{key}"
        runs.setdefault(run_key, {"saved_at": saved_at})
        if duration:
            runs[run_key]["duration"] = duration.group(1).strip()
        evidence = sum(len(a.get("evidence") or []) for a in response.get("areas") or [])
        print(f"{run_key:32s} 근거 {evidence:2d}  {runs[run_key].get('duration', '')}")

    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
