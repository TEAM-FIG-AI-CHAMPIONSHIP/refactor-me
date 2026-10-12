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

3. 오류가 없는 조합을 게시본에 씁니다.

   ```sh
   python3 pipeline/experiments/plain_wording/merge_rewrite.py --run sample-1 --apply
   ```

## 검사 (`wording_checks.py`)

- **오류** — 고치지 않는 필드가 바뀜, 원문 카드에 없던 영문 낱말 · 숫자가 생김, 화면
  칸(`title` · `from` · `to` · `steps`)의 영문 낱말 · 숫자가 화면 칸에도 `body` 에도
  없음, 원문 `body` 의 영문 낱말 · 숫자가 `body` 에서 사라짐
- **경고** — 길이 목표를 넘음, `steps` 줄 수가 바뀜, 화면 칸의 코드 식별자, `title` · `to`
  의 영문 낱말 3개 이상, 풀어 쓰는 말이 남음
- **body 로 옮김** — 화면 칸에서 빠지고 `body` 에만 남은 낱말. 기준상 코드 식별자 ·
  기능 이름이어야 하므로 사람이 훑어봅니다

## 지킬 것

- `run_backfill_suggestion_ids.py` 를 돌리지 않습니다 — `id` 를 바뀐 문구의 해시로 다시
  매겨, `/me` 에 담아 둔 항목이 복원되지 않습니다
- `data/work/` 는 커밋하지 않습니다(gitignore)
