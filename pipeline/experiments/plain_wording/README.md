# plain_wording — 제안 문구 다시 쓰기 (#252)

게시본 제안 카드의 문구를 [`docs/suggestion-wording.md`](../../../docs/suggestion-wording.md)
기준대로 쉬운 말로 다시 씁니다. **재생성이 아닙니다** — 블로그 본문은 다시 읽지 않고,
`id` · `generatedAt` · `evidenceIds` · 경험 항목은 그대로 둡니다.

## 어떻게 돌리나

다시 쓰기는 **API 를 부르지 않고** Claude Code 세션에서 합니다. 한 번만 하는 일이고,
사람이 결과를 보며 고쳐야 해서입니다. 앞으로 새로 생기는 카드는 다시 쓰지 않고
생성 프롬프트에 같은 기준을 넣어 처음부터 맞춥니다(#252 할 일 3).

1. 조합마다 문구 필드만 담은 파일을 씁니다 —
   `data/work/plain_wording/{run}/{회사}__{직무}.wording.json`

   ```json
   {"new": [{"id": "…", "title": "…", "body": "…", "steps": ["…"]}],
    "deepen": [{"id": "…", "from": "…", "to": "…", "body": "…", "steps": ["…"]}]}
   ```

2. 덮고 검사합니다(API 없음).

   ```sh
   python3 pipeline/experiments/plain_wording/merge_rewrite.py --run sample-1 -v
   ```

   조합마다 `오류 · 경고 · body 로 옮김` 이 나오고, 같은 폴더에 `*.report.json` 이 남습니다.
   `--only` 에 없는 조합을 적으면 멈추고, 오류가 난 조합이 있으면 종료 코드가 1입니다.

3. 오류가 없는 조합을 게시본에 씁니다.

   ```sh
   python3 pipeline/experiments/plain_wording/merge_rewrite.py --run sample-1 --apply
   ```

## 검사 (`wording_checks.py`)

- **오류** — 구현 목표(`steps`)를 고침(원문 그대로, 끝 마침표만 뗌), 고치지 않는
  필드가 바뀌거나 생기거나 사라짐, 카드나 필드를 빠뜨림, 원문에 없던 영문 낱말 ·
  숫자가 생김, 제목 칸에서 덜어 낸 영문 낱말 · 숫자가 구현 목표에도 `body` 에도 없음,
  원문 `body` 의 것이 `body` 에서 사라짐
- **경고** — 제목 칸에서 덜어 낸 것이 구현 목표에 없고 `body` 에만 남음, 끝맺음
  (`title` · `to` `~기`, `from` `~봤다면`), 제목 칸 괄호 · `snake_case` · 끝 마침표,
  낯선 말, 괄호 뒤 조사, 같은 괄호 이름을 조합 안에서 다른 말로 옮김
- **구현 목표에 맡김** — 제목 칸에서 덜어 냈고 구현 목표에 그대로 있는 낱말

## 사람이 확인할 것

**검사는 영문 낱말과 숫자만 봅니다.** 기준 문서의 "바꿔 말하지 않기" 와 "결과물 ·
흐름 남기기" 는 한국어라 코드로 못 봅니다.

`--apply` 전에 조합마다 원문(`git show 8b20c0c:data/published/{회사}/{직무}.json`)과
다시 쓴 제목 칸을 나란히 놓고 봅니다.

- 남긴 말이 원문 말 그대로인지 — `매칭` → `묶어`, `대형` → `큰`, `측정` → `재기` 처럼
  가볍게 바꾸지 않았는지
- `title` 끝의 결과물 이름(`생성기` · `연동 서버` · `프록시`)과, 무엇을 받아 무엇으로
  바꿔 내놓는지를 잇는 동사(`읽어` · `합쳐` · `바꿔`)가 남았는지
- 덜어 낸 것이 원문 구현 목표에 있는지. 없으면 남깁니다
- `to` 에 동작이 셋 이상 이어지지 않는지

이미 다시 쓴 조합에서 고른 말을 이어 쓰려면, 다시 쓰기 전에 지금까지의 짝(`원래
이름 → 괄호 바로 앞 낱말`)을 뽑아 참고합니다. 손으로 관리하는 용어집은 두지 않습니다
— 다시 쓴 게시본이 곧 용어집입니다.

```sh
python3 -c 'import json,sys,pathlib; sys.path.insert(0,"pipeline/experiments/plain_wording"); from wording_checks import glossary
for p in sorted(pathlib.Path("data/published").glob("*/*.json")):
    if p.name == "index.json": continue
    for name, words in sorted(glossary(json.loads(p.read_text())).items()): print(name, "←", ", ".join(sorted(words)), f"({p.parent.name}/{p.stem})")'
```

## 지킬 것

- `run_backfill_suggestion_ids.py` 를 돌리지 않습니다. 다시 쓴 카드의 `id` 는 바뀐 문구의
  해시가 아닙니다. 그 스크립트도 이제 해시 모양 `id` 는 건드리지 않고 세어 알리기만
  합니다 — 전처럼 다시 매기면 `/me` 에 담아 둔 항목과 공유 링크가 모두 끊깁니다
- `data/work/` 는 커밋하지 않습니다(gitignore)
