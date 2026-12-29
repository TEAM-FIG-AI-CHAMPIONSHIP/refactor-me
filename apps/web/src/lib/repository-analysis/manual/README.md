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
`claude-sonnet-5-6`이라(#406) **Sonnet으로 돌린 결과가 실제 성적**입니다.

> ⚠️ **읽기 도구가 붙이는 줄 번호를 조심하세요.** 서브에이전트는 프롬프트를 파일로
> 읽는데, 읽기 도구가 `cat -n` 형식으로 **문서 전체 줄 번호를 앞에 덧붙입니다.** 그러면
> 에이전트 눈에 번호가 두 벌 보입니다 — 바깥(도구가 붙인 것)과 안쪽(프롬프트에 실제로
> 있는 것). 2회차에서 Haiku가 바깥 번호를 집어 `useTheme.tsx`(49줄)에 `1157-1208`을
> 적었고, 그 값은 프롬프트 파일에서 그 블록이 시작하는 줄과 정확히 일치했습니다.
>
> **실제 API 경로에는 바깥 번호가 없습니다.** 사람이 claude.ai에 붙여넣을 때도
> 마찬가지입니다. 이건 서브에이전트로 우회할 때만 생기는 **측정 잡음**이라,
> `line_out_of_range` 숫자를 읽을 때 감안해야 합니다.
>
> **그래서 같은 조합을 3회씩 돌립니다.** 4회차에서 잰 폭은 판정 재현율 6%p,
> 통과율 9%p 입니다. 한 번만 돌리면 변경의 효과와 이 폭을 구분할 수 없습니다.
>
> 바깥 번호를 무시하라고 명시해도 **절반만 고쳐졌습니다**
> (`runs/haiku-v2-linenum-probe/`). 그러니 경고를 넣더라도 이 숫자는 여전히 실제
> API보다 나쁘게 나온다고 보는 편이 안전합니다.

## 3. 세기

```bash
npm run analysis:import     # 한 묶음을 본다
npm run analysis:variance   # 여러 회차의 폭을 본다
```

**판정 쪽 변경을 확인하려면 3회씩 돌립니다.** 응답을 `reps/rep1/responses/`,
`reps/rep2/responses/` … 로 나눠 두면 `analysis:variance` 가 회차별로 세고 폭을
찍어 줍니다. 회차 폴더 하나가 `manual_prompts/` 와 **같은 구조**여야 합니다.

```
reps/rep1/responses/{조합}.json
reps/rep2/responses/{조합}.json
reps/rep3/responses/{조합}.json
```

`analysis:import` 는 `responses/` 하나만 봅니다 — 붙여넣는 중에 무엇이 걸리는지
빠르게 볼 때 씁니다.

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

## 실제 API로 재기 (과금)

잔액이 있으면 붙여넣기 칸을 라우트가 쓰는 `callAnalysis()`로 바꿔 한 번에 돕니다.
모델 · 시스템 프롬프트 · 출력 상한 · 응답 파싱이 제품과 같아서, 채팅으로는 안 보이는
`max_tokens` 잘림과 비용 · 시간까지 나옵니다.

```bash
ONLY=notification-system RUN_ID=trial-1 npm run analysis:measure   # 하나만 먼저
RUN_ID=baseline-1 npm run analysis:measure                         # 표본 10개 전부
ANTHROPIC_MODEL=claude-haiku-4-5-20251001 RUN_ID=haiku45-1 npm run analysis:measure
```

**표본 하나에 한 번씩 과금됩니다.** Haiku 4.5로 10개를 한 번 돌리면 약 $0.25였고(#264),
Sonnet 5.6은 호출당 약 2.5배입니다(#406).
결과는 `data/work/repository_analysis/api_runs/<RUN_ID>/`에 프롬프트 · 응답 · `measure_report.json`
으로 남고, 표는 `analysis:import`와 같은 것에 호출별 토큰 · 비용 · 시간이 붙습니다.
시간은 모델 호출만 잽니다(GitHub 수집 제외).

표본은 `samples.ts`의 `MEASURE_SAMPLES`입니다. 팀원 저장소를 앞에 둔 이유는 정답지가
"봐야 할 파일"까지만 적혀 있어서 **경험이 맞는지는 저장소 주인이 후보를 보고 확인해야**
하기 때문입니다. 정답지가 없는 저장소(시연 저장소)는 `url`을 직접 적어 넣습니다.

단가는 `measure.script.ts`의 `PRICES`에 있고, 없는 모델은 비용 칸이 비어 나옵니다.

## 시연 결과 고정

시연 저장소는 라우트가 모델을 부르지 않고 미리 받아 둔 결과(`pinned-results.json`)를
돌려줍니다. 메모리 캐시는 배포판에서 인스턴스마다 따로라 시연 중에 비어 있을 수 있습니다.

```bash
RUN_ID=baseline-1 KEY=sejong-life-be__backend REVIEWED_BY=DaeunSon NOTE="#264" npm run analysis:pin
```

`analysis:measure`가 남긴 응답 하나를 라우트와 같은 검증에 통과시켜 넣습니다. **키가 메모리
캐시와 같아서** 저장소의 파일이 바뀌거나 버전(분석 · 프롬프트 · 카탈로그 · 선별)이 오르면
쓰이지 않고 평소처럼 모델을 부릅니다. 그때는 다시 재고 넣습니다. 실행의 버전이 지금 코드와
다르면 명령이 멈춥니다.

키는 커밋이 아니라 **트리 sha**입니다. 파일이 그대로인 머지 커밋이 쌓여도 계속 맞습니다.
트리 sha 를 남기기 전에 뽑은 실행은 넣을 수 없어서 명령이 멈춥니다.

넣기 전에 저장소 주인이나 대신 확인한 사람이 후보를 봐야 합니다(`REVIEWED_BY`).

## 채팅으로 붙일 때 API와 달라지는 점

API는 `system`과 `message`를 갈라 보내지만 채팅 UI에는 그 자리가 없어 이어 붙입니다.
경계를 `---`로 눈에 보이게 남겨 뒀습니다 — 나중에 실제 호출과 결과가 다를 때 "붙이는
방식이 달라서인지"를 먼저 지울 수 있어야 합니다.

시스템 블록 안에 울타리 문자열이 그대로 한 줄 있습니다(신뢰 경계를 설명하는
문장입니다). API에서도 같은 글자가 같은 자리에 가므로 우회 때문에 생긴 차이는 아닙니다.

**서브에이전트로 돌린 결과는 API 호출과 완전히 같지 않습니다.** 하네스가 자체 시스템
프롬프트를 덧씌우므로, 프롬프트·선별기 문제를 찾는 데는 충분하지만 **비용·성능 수치로는
쓸 수 없습니다.**
