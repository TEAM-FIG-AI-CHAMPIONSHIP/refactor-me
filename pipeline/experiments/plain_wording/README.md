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

- **오류** — 고치지 않는 필드(문구 필드가 아닌 것 전부, 카드 밖 포함)가 바뀌거나
  생기거나 사라짐, 카드나 필드를 다시 쓰지 않고 빠뜨림, 원문 카드에 없던 영문 낱말 ·
  숫자가 생김, 화면 칸(`title` · `from` · `to` · `steps`)의 영문 낱말 · 숫자가 화면
  칸에도 `body` 에도 없음, 원문 `body` 의 영문 낱말 · 숫자가 `body` 에서 사라짐
- **경고** — 길이 목표를 넘음, 끝맺음(`title` · `to` `~기`, `from` `~봤다면`, `steps`
  `~다`)이 다름, 괄호 뒤 조사가 괄호 앞 말과 안 맞음, 같은 괄호 이름을 조합 안에서 다른
  말로 옮김(괄호 바로 앞 낱말로 견줌), `steps` 줄 수가 바뀜, 괄호 밖 화면
  칸의 `snake_case`, 문서의 "낯선 말" 이 남음, 끝 마침표
- **body 로 옮김** — 화면 칸에서 빠지고 `body` 에만 남은 낱말. 기준상 코드 식별자 ·
  기능 이름이어야 하므로 사람이 훑어봅니다

## 사람이 확인할 것

**검사는 영문 낱말과 숫자만 봅니다.** 한국어로만 적힌 말이나 동작은 빠지거나 새로
생겨도 "오류 0" 으로 통과합니다. 실제로 토스 카드에서 `배치·대시보드·서비스 쿼리` 가
`여러 종류 쿼리` 로 묶여 `서비스 쿼리` · `배치성` 이 사라졌는데 검사는 통과했습니다.

`--apply` 전에 조합마다 원문(`git show 8b20c0c:data/published/{회사}/{직무}.json`)과
다시 쓴 카드를 나란히 놓고 봅니다.

- 원문 `to` 와 `steps` 의 동작이 화면 칸 어딘가에 다 있는지
- 여러 개를 묶은 말(`배치·대시보드·서비스`)이 `여러 종류` 처럼 뭉뚱그려지지 않았는지
- 길이를 맞추느라 조사가 빠지지 않았는지(`정도 재기` → `정도를 재기`)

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
