# 결제 없이 판정을 돌려 보는 법 (#98 3번)

Anthropic 잔액이 0이라 실제 호출을 한 번도 못 했습니다. `count_tokens` 도 무료
엔드포인트지만 잔액이 없으면 400 `credit balance` 로 막힙니다.

그래서 **가운데의 호출만 사람이 대신합니다.** 앞(프롬프트 조립)과 뒤(응답 검증)는
`/api/repository-analysis` 가 쓰는 것과 **같은 코드**가 그대로 돕니다.

```
  수집(GitHub, 무료) → buildRequest() → [ 사람이 claude.ai 에 붙여넣기 ] → reviewCandidates() → 표
        └─ export ─────────────────┘                                    └─ import ──────────┘
```

우회가 성립하는 이유는 `buildRequest()` 가 아무것도 부르지 않고 `{ system, message }`
문자열만 뱉고, `reviewCandidates()` 가 호출과 완전히 분리된 순수 검증이기 때문입니다.
백엔드가 `pipeline/experiments/c_an_generation/` 에서 쓰는 것과 같은 패턴입니다.

**프롬프트를 여기서 새로 짜지 않습니다.** 새로 짜면 실험이 재는 것이 제품이 보내는 것과
달라져, 나온 숫자를 제품에 쓸 수 없습니다.

## 무엇을 알 수 있고 무엇은 못 하나

| 알 수 있는 것 | |
| --- | --- |
| 프롬프트 품질·후보 정확도 | 사람이 읽고 판단 |
| 검증에서 무엇이 얼마나 버려지는가 | 이유 6종별 건수 |
| **실제로 인용된 파일** | 정답지(`labels.json`)와 대조 |
| **한 번도 인용되지 않는 종류** | 그 종류의 할당량은 낭비된 토큰 — #98 1번의 재조정 근거 |

| 못 하는 것 | 왜 |
| --- | --- |
| 프롬프트 캐싱 실측 | claude.ai 는 `cache_read_input_tokens` 를 주지 않음 |
| Haiku 4.5 vs Sonnet 5 비용 비교표, Batch API | 결제 필요 |
| 토큰 수 세기 | `count_tokens` 가 잔액 0 에서 막힘 |

## 1. 프롬프트 만들기

```bash
cd apps/web
npm run analysis:export
```

GitHub 만 부릅니다(무료). `apps/web/.env.local` 의 `GITHUB_TOKEN` 을 읽습니다 — 없어도
돌지만 익명은 시간당 60회라 표본 다섯 곳이면 한 번은 되고 두 번째가 막힙니다.

나오는 곳은 `data/work/repository_analysis/manual_prompts/` 입니다.

```
prompts/{slug}__{roleId}.txt     붙여넣을 것
responses/                       여기에 답을 저장
prompt_manifest.json             보낸 것을 박제한 기록
```

표본을 좁히려면 `ONLY=django-board,documind-rag npm run analysis:export`.

**`data/work/` 는 `.gitignore` 대상입니다.** 용량 때문이 아니라 커밋하면 안 되기
때문입니다 — 프롬프트 파일에는 남의 저장소 원문이 통째로 들어 있고,
`docs/collaboration.md` 가 그것을 커밋 금지로 못박았습니다.

## 2. 붙여넣기

`prompts/*.txt` 를 통째로 복사해 **조합 하나당 claude.ai 새 대화 하나**에 붙여넣습니다.
나온 JSON 객체를 `responses/` 아래 **같은 이름 `.json`** 으로 저장합니다.

**한 대화에 두 개를 이어서 묻지 않습니다.** `#144` 에서 12개 회사 37개 제안이 전량
폐기된 적이 있습니다 — 여러 건을 한 대화에서 연달아 물으면 모델이 매번 새로 고민하는
대신 앞의 답에서 만든 자기 패턴을 반복 재생산합니다.

## 3. 세기

```bash
npm run analysis:import
```

아무것도 부르지 않습니다. manifest 가 보낸 것을 통째로 들고 있어서 며칠 뒤에 돌려도
같은 답이 나옵니다. 응답이 아직 없는 조합은 건너뛰고 몇 개가 비었는지만 알려 줍니다 —
다섯 개를 한자리에서 다 붙여넣을 필요는 없습니다.

manifest 가 본문까지 박제하는 이유가 있습니다. 검증은 "인용한 경로가 우리가 실제로
보낸 파일인가" 를 묻는데, 그 기준 목록을 나중에 다시 만들면 답이 달라집니다 — 저장소에
커밋이 하나만 더 쌓여도 선별 결과가 바뀌고, 그러면 멀쩡한 인용이 `unknown_path` 로
잡힙니다.

## 표본 다섯 개를 고른 기준

정답지가 붙어 있는 저장소(`evidence-benchmark/labels.json`)에서만 고릅니다. 정답지가
없으면 "그럴듯한 후보가 나왔다" 이상은 말할 수 없습니다.

| 조합 | 파일 수 | 왜 |
| --- | ---: | --- |
| `django-board__backend` | 38 | 8칸이 남아돌아 정답지에 없는 파일로 채워지는 쪽 |
| `chongchong-backend__backend` | 848 | 요구사항 7개 중 셋을 놓치는 쪽 |
| `documind-rag__data-ai` | 181 | 선별 v11 을 끌어냈지만 재현율 43% 로 여전히 낮음 |
| `interactive-portfolio-2026__frontend` | 35 | 프론트엔드는 얇은 껍데기가 많아 강등이 가장 많이 일어날 자리 |
| `dpm-team5-ios__mobile` | 811 | 모바일은 아직 한 번도 판정을 돌려 보지 않음 |

앞의 둘은 `docs/repository-evidence.md` 의 평균 뒤에 숨어 있던 양극단입니다. 전체
재현율 69.9% · 낭비율 14.7% 는 평균이고 개별 편차가 그보다 훨씬 큽니다. **저장소 크기에
따라 칸 수를 바꾸는 것은 한 번도 시도된 적이 없습니다.**

## 돌려 보기 전에 이미 나온 것

`npm run analysis:export` 만으로(호출 없이) 확인된 것들입니다.

**§10.3 의 "저장소당 4만 자" 상한은 본문에만 걸립니다.** 실제로 나가는 문자열은 줄 번호와
울타리가 붙어 그보다 큽니다.

```
조합                                     본문합   message    덧붙음
django-board__backend                     8,772    10,213   +16.4%
chongchong-backend__backend              22,652    23,947    +5.7%
documind-rag__data-ai                    30,438    33,375    +9.6%
interactive-portfolio-2026__frontend     36,796    41,088   +11.7%  ← 본문은 상한 아래, 나가는 건 위
dpm-team5-ios__mobile                    30,327    31,272    +3.1%
```

평균 27,979자로 §10.3 의 목표(20,000~25,000자)보다 위입니다.

**`django-board` 의 8칸 중 5칸이 이미 낭비로 판정된 파일입니다.** `settings.py`,
`manage.py`, `asgi.py`, `admin.py`(86B), 그리고 마이그레이션 — 정답지 v4 가 "프레임워크
boilerplate" 로 낭비 목록에 직접 적어 둔 바로 그 파일들입니다. 정작 요구사항인
`polls/models.py` 와 `polls/forms.py` 는 안 들어갔습니다.

**설정 파일이 코드로 쓰여 있으면 §11.2 강등이 안 걸립니다.** 강등은 `kind` 가
`source`·`test` 가 아닐 때만 발동하는데, Django 의 `settings.py` 는 `.py` 라서
`kind=source` 입니다. "README 와 설정 파일만 인용한 `strong_signal`" 을 낮추라는
규칙이 **설정이 코드 파일인 생태계에서는 통과합니다.** 돌려 보고 실제로 그런 후보가
나오는지 확인할 자리입니다.

## 채팅으로 붙일 때 API 와 달라지는 점

API 는 `system` 과 `message` 를 갈라 보내지만 채팅 UI 에는 그 자리가 없어 이어 붙입니다.
경계를 `---` 로 눈에 보이게 남겨 뒀습니다 — 나중에 실제 호출과 결과가 다를 때 "붙이는
방식이 달라서인지" 를 먼저 지울 수 있어야 합니다.

시스템 블록 안에 울타리 문자열이 그대로 한 줄 있습니다(신뢰 경계를 설명하는 문장입니다).
API 에서도 같은 글자가 같은 자리에 가므로 우회 때문에 생긴 차이는 아닙니다.
