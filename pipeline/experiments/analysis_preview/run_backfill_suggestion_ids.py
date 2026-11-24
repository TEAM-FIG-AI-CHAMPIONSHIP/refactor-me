"""게시된 Analysis의 제안 ``id``를 내용 기반으로 제자리에서 바꿉니다 (#192).

전에는 id 가 ``sg-{제목 슬러그}`` 였는데, 한국어 제목은 ASCII 로 남는 글자가
없어 ``sg-suggestion`` 으로 폴백하고 ``-2``·``-3`` 은 **그 파일에서 몇 번째로
나왔는지**였습니다. 그래서 제안이 하나 늘거나 빠지면 같은 id 가 다른 카드에
붙었습니다 — 실제 전량 재생성 커밋(``28b3fa2``) 앞뒤를 71조합으로 대조하면
살아남은 id 122개가 하나도 빠짐없이 다른 제안을 가리킵니다.

변환 쪽은 고쳤지만 **이미 게시된 파일은 안 바뀝니다.** ``run_publish.py`` 로
다시 만들면 ``data/work/c_an_outputs`` (gitignore) 가 필요하고 제안 문장까지
달라집니다. 이 스크립트는 ``data/published`` 를 읽어 ``id`` 만 다시 매기고
나머지는 그대로 둡니다.

**이미 해시 모양인 id 는 건드리지 않습니다(#252).** 게시본 문구를 쉬운 말로
다시 쓰면서 id 를 일부러 그대로 두었습니다 — 같은 프로젝트의 문구만 바뀐
것이라, 그때 쓰던 ``/me`` 공유 링크(``?picked=…&v=…``)와 담아 둔 항목이 그대로
이어져야 했습니다(``/me`` 담기는 #329 에서 뺐습니다). 그래서 그 카드의 id 는
이제 **지금 문구의 해시가 아닙니다.** 전처럼 해시가 안 맞는 id 를 모두 다시
매기면 다시 쓴 카드 전부의 id 와 ``generatedAt`` 이 바뀌어 담아 둔 것이 모두
끊깁니다. 이 스크립트는 옛 ``sg-{제목 슬러그}`` 모양만 바꾸고, 해시 모양인데
문구와 안 맞는 것은 세어 알리기만 합니다.

``generatedAt`` 도 같이 올립니다. 이 스크립트를 만들 때 화면은 담아 둔 주소가
어느 판에서 나왔는지를 ``?v={generatedAt}`` 로 확인했고, id 를 바꾸면서 판을
그대로 두면 **옛 북마크가 가드를 통과한 뒤 아무것도 가리키지 못했습니다.** 그
주소를 읽던 ``roadmap-picks.ts`` 는 #342 에서 지웠습니다.

실행 (저장소 루트에서)::

    python pipeline/experiments/analysis_preview/run_backfill_suggestion_ids.py
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.analysis_converter import (  # noqa: E402
    deepen_suggestion_id,
    new_suggestion_id,
)

PUBLISHED_ROOT = REPO_ROOT / "data" / "published"

# 변환기가 매기는 모양(``sg-{내용 해시 16자}``). 이 모양이면 이미 옮겨 온 id 입니다.
HASH_ID_RE = re.compile(r"^sg-[0-9a-f]{16}$")


def rewrite_suggestion_ids(analysis: dict) -> tuple[int, int]:
    """옛 모양의 제안 id 를 내용 기반으로 다시 매깁니다.

    ``(바꾼 개수, 해시 모양이라 두었지만 문구와 안 맞는 개수)`` 를 돌려줍니다.

    두 번째 수는 "다시 쓴 카드 수" 가 아닙니다. 해시가 안 맞는 까닭은 둘입니다 —
    #252 로 제목 칸을 다시 쓴 카드, 그리고 변환기가 id 를 생성기 원문(끝 마침표
    포함)으로 매긴 뒤 화면 칸에서 마침표를 떼어 실은 새 카드.
    """
    suggestions = analysis.get("suggestions") or {}
    changed = kept = 0

    def apply(item: dict, fresh: str) -> None:
        nonlocal changed, kept
        current = item.get("id") or ""
        if current == fresh:
            return
        if HASH_ID_RE.match(current):
            kept += 1  # 다시 쓴 카드(#252) 또는 마침표를 뗀 새 카드 — 담아 둔 것이 끊기지 않게 둡니다
            return
        item["id"] = fresh
        changed += 1

    for item in suggestions.get("new") or []:
        apply(item, new_suggestion_id(item.get("title", ""), item.get("steps") or []))

    for item in suggestions.get("deepen") or []:
        apply(
            item,
            deepen_suggestion_id(
                item.get("from", ""), item.get("to", ""), item.get("steps") or []
            ),
        )

    return changed, kept


def main() -> int:
    index = json.loads((PUBLISHED_ROOT / "index.json").read_text(encoding="utf-8"))
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    files = files_changed = ids_changed = ids_kept = 0
    collisions: list[str] = []

    for company in index.get("companies", []):
        for job in company.get("jobs", []):
            path = PUBLISHED_ROOT / company["slug"] / f"{job['slug']}.json"
            if not path.exists():
                continue
            analysis = json.loads(path.read_text(encoding="utf-8"))
            changed, kept = rewrite_suggestion_ids(analysis)
            files += 1
            ids_changed += changed
            ids_kept += kept

            # 조합 안 유일성은 계약입니다. 내용이 완전히 같은 제안이 둘이면
            # 여기서 걸립니다 — 지금 게시본에는 0건입니다.
            suggestions = analysis.get("suggestions") or {}
            ids = [s["id"] for s in (suggestions.get("new") or [])]
            ids += [s["id"] for s in (suggestions.get("deepen") or [])]
            if len(ids) != len(set(ids)):
                collisions.append(f"{company['slug']}/{job['slug']}")

            if changed:
                files_changed += 1
                analysis["generatedAt"] = stamp
                path.write_text(
                    json.dumps(analysis, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )

    print(f"파일 {files}개 중 {files_changed}개에서 제안 id {ids_changed}개를 다시 매겼습니다")
    if files_changed:
        print(f"generatedAt → {stamp}")
    else:
        # 멱등성을 확인하려고 두 번 돌린 사람에게 "또 올렸나?" 로 읽힙니다.
        # 실제로 안 쓴 값이면 찍지 않습니다.
        print("바뀐 것이 없어 generatedAt 도 그대로입니다")
    if ids_kept:
        print(
            f"해시 모양이지만 지금 문구와 안 맞는 id {ids_kept}개는 그대로 두었습니다"
            "(#252 다시 쓰기 · 변환기가 끝 마침표를 뗀 카드)"
        )
    if collisions:
        print("⚠ 내용이 같아 id 가 겹친 조합:", ", ".join(collisions))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
