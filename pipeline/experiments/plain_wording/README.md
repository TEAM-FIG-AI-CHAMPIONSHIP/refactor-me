# plain_wording — 제안 문구 다시 쓰기 (#252)

게시본 제안 카드의 문구를 [`docs/suggestion-wording.md`](../../../docs/suggestion-wording.md)
기준대로 쉬운 말로 다시 씁니다. **재생성이 아닙니다** — 블로그 본문은 다시 읽지 않고,
`id` · `generatedAt` · `evidenceIds` · 경험 항목은 그대로 둡니다.

## 어떻게 돌리나

다시 쓰기는 **API 를 부르지 않고** Claude Code 세션에서 합니다. 사람이 결과를 보며
고쳐야 해서입니다. 새로 생기는 카드도 같은 방식으로 다듬습니다(아래 "새 카드를 다듬을 때").

1. 조합마다 문구 필드만 담은 파일을 씁니다 —
   `data/work/plain_wording/{run}/{회사}__{직무}.wording.json`. 틀은 게시본에서 만듭니다:

   ```sh
   pipeline/.venv/bin/python pipeline/experiments/plain_wording/merge_rewrite.py --run {run} \
       --init --only kt-cloud/backend line-plus/data-ai
   ```

   ```json
   {"new": [{"id": "…", "title": "…", "body": "…", "steps": ["…"]}],
    "deepen": [{"id": "…", "from": "…", "to": "…", "body": "…", "steps": ["…"]}]}
   ```

   `steps` 와 `body` 는 원문 그대로 넣습니다(`steps` 는 끝 마침표만 뗌). 다시 쓰는 것은
   `title` · `from` · `to` 뿐입니다.

2. 덮고 검사합니다(API 없음).

   ```sh
   python3 pipeline/experiments/plain_wording/merge_rewrite.py --run sample-1 -v
   ```

   조합마다 `오류 · 경고 · 구현 목표에 맡김` 이 나오고, 같은 폴더에 `*.report.json` 이 남습니다.
   `--only` 에 없는 조합을 적으면 멈추고, 오류가 난 조합이 있으면 종료 코드가 1입니다.

3. 오류가 없는 조합을 게시본에 씁니다.

   ```sh
   python3 pipeline/experiments/plain_wording/merge_rewrite.py --run sample-1 --apply
   ```

## 새 카드를 다듬을 때 (갱신 PR)

갱신 루프(#274)가 새 카드를 더하면, **PR 을 만들기 전에** Claude Code 세션에서 위 다시 쓰기를
돌립니다. #252 에서 624장을 다시 쓴 방식 그대로입니다.

**왜 API 가 아니라 세션인가.** 생성 프롬프트(`export_prompts.py`)에는 끝맺음 · 괄호 · 마침표
같은 모양 규칙만 있고, 생성 응답을 가져올 때와 게시본을 만들 때는 그 모양이 틀린 카드를
알리기만 합니다. 막는 것은 `--apply` 와 게시본 테스트(CI)입니다. "steps 에 있는 수단만 덜어 내기" 는 판단이라, API 로 생성 단계에 넣거나(토스/백엔드)
다시 쓰기를 한 번 더 부르면(#276 kt cloud/백엔드 두 번) 호출마다 덜어 내는 곳이 달라졌고 실험의
핵심 조건까지 덜어 냈습니다. 갱신 한 번에 새 카드는 조합당 2장 안팎이라 세션으로 충분합니다.

1. 갱신된 조합의 틀을 만듭니다 — `--init --only <갱신된 조합>`. 앞서 다시 쓴 카드는 이미
   기준에 맞아 그대로 두면 됩니다
2. 서브에이전트에게 [`BRIEF.md`](BRIEF.md) 경로 · 실행 이름 · 맡은 조합을 주고 다시 쓰게 합니다
   (한 서브에이전트에 8조합 안팎)
3. 전체를 한 번 더 검사합니다 — `merge_rewrite.py --run {run} --only <갱신된 조합>`
4. 보고의 "확인이 필요한 카드" 를 **원문 / 수정** 짝으로 사람에게 보이고 확인받습니다.
   제목은 `title`, 업그레이드는 `from → to` 로 칸을 나눠 보입니다
5. `--apply` 로 게시본에 쓰고 다시 봅니다. `--apply` 가 이미 게시 기준(`suggestion_wording`)의
   오류를 막으므로, 따로 돌릴 것은 둘입니다
   - 문구: `pipeline/.venv/bin/python -m pytest pipeline/tests/test_suggestion_wording.py`
   - 무결성: `validate_analysis(analysis, catalog, min_new_suggestions=0, min_deepen_suggestions=0)`
     — 변환기와 같은 인자입니다. 기본값으로 돌리면 이번 변경과 무관하게 심화 카드가 2장인
     조합이 개수 하한(3장)에 걸립니다. 게시는 개수를 게이트(`check_gate`)로만 봅니다

## 검사 (`wording_checks.py`)

- **오류** — 구현 목표(`steps`)나 `body` 를 고침(원문 그대로, 구현 목표는 끝 마침표만 뗌), 고치지 않는
  필드가 바뀌거나 생기거나 사라짐, 카드나 필드를 빠뜨림, 원문에 없던 영문 낱말 ·
  숫자가 생김
- **경고** — 제목 칸에서 덜어 낸 것이 구현 목표에 없음(원문 `body` 에만 있거나 카드에서 사라짐), 끝맺음
  (`title` · `to` `~기`, `from` `~봤다면`), 제목 칸 괄호 · `snake_case` · 끝 마침표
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
- 덜어 낸 것이 원문 구현 목표에 있는지. 없으면 남깁니다 — 한국어 사실(`매일 자동으로`)도
  검사가 못 보니 여기서 봅니다
- `to` 에 동작이 셋 이상 이어지지 않는지. 셋째를 덜어 냈다면 끝의 확인 · 측정(`비교하기`)이
  남았는지

## 지킬 것

- `run_backfill_suggestion_ids.py` 를 돌리지 않습니다. 다시 쓴 카드의 `id` 는 바뀐 문구의
  해시가 아닙니다. 그 스크립트도 이제 해시 모양 `id` 는 건드리지 않고 세어 알리기만
  합니다 — 전처럼 다시 매기면 `/me` 에 담아 둔 항목과 공유 링크가 모두 끊기던
  때였습니다(`/me` 담기는 #329 에서 뺐습니다)
- `data/work/` 는 커밋하지 않습니다(gitignore)
