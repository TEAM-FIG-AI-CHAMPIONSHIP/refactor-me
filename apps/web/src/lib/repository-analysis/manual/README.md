# 결제 없이 판정을 돌리는 법

**이 문서는 조작 설명서입니다.** 무엇을 목표로 하는지, 지금까지 무엇이 나왔는지는
[`docs/repository-analysis.md`](../../../../../../docs/repository-analysis.md)에 있습니다.
여기는 **명령어와 주의사항**만 적습니다.

## 왜 사람이 끼어드나

API 잔액이 0이라 가운데 한 칸이 막혔습니다. 앞뒤는 코드라 공짜로 돕니다.

```
  수집(GitHub, 무료) → buildRequest() → [ 사람이 붙여넣기 ] → reviewCandidates() → 표
        └─ analysis:export ─────────┘                      └─ analysis:import ──┘
```

우회가 성립하는 이유는 `buildRequest()`가 아무것도 부르지 않고 `{ system, message }`
문자열만 뱉고, `reviewCandidates()`가 호출과 완전히 분리된 순수 검증이기 때문입니다.
백엔드가 `pipeline/experiments/c_an_generation/`에서 쓰는 것과 같은 패턴입니다.

**프롬프트를 여기서 새로 짜지 않습니다.** 새로 짜면 실험이 재는 것이 제품이 보내는 것과
달라져, 나온 숫자를 제품에 쓸 수 없습니다. 라우트가 쓰는 함수를 그대로 부릅니다.

## 1. 프롬프트 만들기

```bash
cd apps/web
npm run analysis:export
```

GitHub만 부릅니다(무료). `apps/web/.env.local`의 `GITHUB_TOKEN`을 읽습니다 — 없어도
돌지만 익명은 시간당 60회라 표본 다섯 곳이면 한 번은 되고 두 번째가 막힙니다.

나오는 곳은 `data/work/repository_analysis/manual_prompts/`입니다.

```
prompts/{slug}__{roleId}.txt     붙여넣을 것
responses/                       여기에 답을 저장
prompt_manifest.json             보낸 것을 박제한 기록
runs/{모델이름}/                  회차별 보관 (직접 복사해 둡니다)
```

표본을 좁히려면 `ONLY=django-board,documind-rag npm run analysis:export`.

**`data/work/`는 `.gitignore` 대상입니다.** 용량 때문이 아니라 커밋하면 안 되기
때문입니다 — 프롬프트 파일에는 남의 저장소 원문이 통째로 들어 있고,
`docs/collaboration.md`가 그것을 커밋 금지로 못박았습니다.

## 2. 붙여넣기

`prompts/*.txt`를 통째로 복사해 **조합 하나당 새 대화 하나**에 붙여넣습니다. 나온 JSON
객체를 `responses/` 아래 **같은 이름 `.json`**으로 저장합니다.

> **한 대화에 두 개를 이어서 묻지 않습니다.** `#144`에서 12개 회사 37개 제안이 전량
> 폐기된 적이 있습니다 — 여러 건을 한 대화에서 연달아 물으면 모델이 매번 새로 고민하는
> 대신 앞의 답에서 만든 자기 패턴을 반복 재생산합니다.

Claude Code 서브에이전트로 돌려도 됩니다(조합당 새 에이전트 하나 = 새 대화 하나).
그때는 **정답지와 채점 코드를 못 보게 막아야 합니다** — `labels.json`,
`evidence-benchmark/`, `repository-analysis/` 접근을 금지하지 않으면 실험이 오염됩니다.

모델을 지정하려면 서브에이전트의 `model`을 씁니다. 제품 기본값은
`claude-haiku-4-5-20251001`이라 **Haiku로 도는지가 실제 성적**입니다.

## 3. 세기

```bash
npm run analysis:import
```

아무것도 부르지 않습니다. 응답이 아직 없는 조합은 건너뛰고 몇 개가 비었는지만 알려
줍니다 — 다섯 개를 한자리에서 다 붙여넣을 필요는 없습니다.

manifest가 본문까지 박제하는 이유가 있습니다. 검증은 "인용한 경로가 우리가 실제로 보낸
파일인가"를 묻는데, 그 기준 목록을 나중에 다시 만들면 답이 달라집니다 — 저장소에 커밋이
하나만 더 쌓여도 선별 결과가 바뀌고, 그러면 멀쩡한 인용이 `unknown_path`로 잡힙니다.

## 4. 기록하기

**결과를 회차 문서로 남깁니다.** 양식과 규칙은
[`docs/repository-analysis/runs/README.md`](../../../../../../docs/repository-analysis/runs/README.md).

돌리기 전에 `responses/`를 비우고, 끝나면 `runs/{모델이름}/`으로 복사해 둡니다. 안 그러면
다음 회차가 덮어씁니다.

## 표본 다섯 개

정답지가 붙어 있는 저장소(`evidence-benchmark/labels.json`)에서만 고릅니다. 정답지가
없으면 "그럴듯한 후보가 나왔다" 이상은 말할 수 없습니다.

| 조합 | 파일 수 | 왜 |
| --- | ---: | --- |
| `django-board__backend` | 38 | 8칸이 남아돌아 정답지에 없는 파일로 채워지는 쪽 |
| `chongchong-backend__backend` | 848 | 요구사항 7개 중 셋을 놓치는 쪽 |
| `documind-rag__data-ai` | 181 | 선별 v11을 끌어냈지만 재현율 43%로 여전히 낮음 |
| `interactive-portfolio-2026__frontend` | 35 | 프론트엔드는 얇은 껍데기가 많아 강등이 가장 많이 일어날 자리 |
| `dpm-team5-ios__mobile` | 811 | 모바일은 판정을 돌려 본 적이 없었음 |

앞의 둘은 `docs/repository-evidence.md`의 평균 뒤에 숨어 있던 양극단입니다. 전체 재현율
69.9%·낭비율 14.7%는 평균이고 개별 편차가 그보다 훨씬 큽니다. **저장소 크기에 따라 칸
수를 바꾸는 것은 한 번도 시도된 적이 없습니다.**

표본을 늘리려면 `samples.ts`에 추가하고, 그 저장소가 `labels.json`에 있어야 합니다.

## 채팅으로 붙일 때 API와 달라지는 점

API는 `system`과 `message`를 갈라 보내지만 채팅 UI에는 그 자리가 없어 이어 붙입니다.
경계를 `---`로 눈에 보이게 남겨 뒀습니다 — 나중에 실제 호출과 결과가 다를 때 "붙이는
방식이 달라서인지"를 먼저 지울 수 있어야 합니다.

시스템 블록 안에 울타리 문자열이 그대로 한 줄 있습니다(신뢰 경계를 설명하는
문장입니다). API에서도 같은 글자가 같은 자리에 가므로 우회 때문에 생긴 차이는 아닙니다.

**서브에이전트로 돌린 결과는 API 호출과 완전히 같지 않습니다.** 하네스가 자체 시스템
프롬프트를 덧씌우므로, 프롬프트·선별기 문제를 찾는 데는 충분하지만 **비용·성능 수치로는
쓸 수 없습니다.**
