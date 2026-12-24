# refresh_loop

#274 — 갱신 루프 한 바퀴(새 글 → 요약 → 영역 → 제안 → 게시)를 **명령 하나로 순서대로** 잇는다.

    # 13:00 실제 실행 — 공식 숫자(final-1010)를 다시 돌리지 않고 그 레코드로 시작, 끝까지 ok 면 커밋 · push · draft PR
    python pipeline/experiments/refresh_loop/run_refresh_loop.py --company "kt cloud" --use-run final-1010 --loop-id kt-cloud-1011 --ship

    # 명령만 보기 · 멈춘 단계부터 다시
    python pipeline/experiments/refresh_loop/run_refresh_loop.py --use-run final-1010 --dry-run
    python pipeline/experiments/refresh_loop/run_refresh_loop.py --use-run final-1010 --loop-id kt-cloud-1011 --from attach

## 순서와 담당 (`steps.json`)

| 순서 | key | 할 일 | 담당 |
|---|---|---|---|
| ①② | `collect` | 새 글 수집 · 검증 (`--use-run` 이면 건너뜀) | A |
| ③ | `summarize` | 새 글 요약 · 기술 글 판정 | B |
| ④ | `attach` | 기존 영역에 붙이기 | B |
| ⑦ | `drop_stale` | 12개월 지난 근거 빼기 | B |
| ⑤ | `regenerate` | 영향받은 조합 제안 재생성 | C |
| ⑥ | `publish` | 게시 파일 만들기 | C |
| ⑧ | `update_seen` | 본 글 장부 갱신 — 이 회사만(`--only {company}`) | A |
| — | `--ship` | 커밋 · push · draft PR (실행 명령이 마지막에) | A |

⑦ 을 ⑤ 앞에 둔다 — 빠진 뒤의 근거로 제안을 다시 만들어야 한다.

**자기 단계의 명령은 `steps.json` 의 `command` 에 채운다.** `null` 이면 그 자리에서 멈춘다. 실행 명령 코드는 고치지 않아도 된다.

## 기술 글 다시 판정 (`steps_rejudge.json`, #341)

③ 은 Haiku 4.5 가 요약하면서 기술 글인지도 함께 가른다. 첫 갱신(12/23)에서 행사 후기 · 제품 홍보 · 뉴스레터가 기술 글로 붙어서, 판정만 하는 단계를 따로 두고 Sonnet 5.5 로 다시 갈랐다.

1. `scripts/classify_engineering.py`: 영역에 붙은 글과 ③ 이 거른 글을 판정 전용 프롬프트로 가른다. "기술 문제를 어떻게 설계 · 구현 · 운영 · 검증 · 분석했는지 설명하는 글"만 기술 글로 본다. 결과는 `--out` 경로(첫 갱신은 `data/research/refresh_loop/first-1224-rejudge/judgments.json`)에 남고, 끊기면 남은 글부터 이어서 돈다
2. 사람이 경계에 있는 글을 본문으로 확인하고, 바꿀 판정을 `overrides.json` 에 적는다(`{"article_id": "engineering" | "not_engineering"}`)
3. 회사마다 `run_refresh_loop.py --steps pipeline/experiments/refresh_loop/steps_rejudge.json` 으로 돌린다. ③' `rejudge_engineering.py` 가 붙어 있던 글 가운데 기술 글이 아닌 것을 영역에서 빼고, 걸러졌던 기술 글은 Sonnet 으로 요약해 ④ 에 넘긴다. 그 뒤 ④(`--allow-empty`: 붙일 글이 없어도 0 으로 끝남) · ⑤ · ⑥ 이 이어 돈다

첫 갱신에서는 405편을 갈라 42편을 빼고 12편을 다시 붙이려 했다(7편 붙음). 판정에 든 비용은 $3.20 이다. 이 단계를 매번 둘지는 #341 에서 정한다.

## 단계 스크립트가 받는 것

명령 안의 `{자리}` 가 바뀌고, 같은 값이 환경변수로도 들어간다.

| 자리 | 환경변수 | 값 |
|---|---|---|
| `{python}` | — | 실행 명령을 돌린 파이썬 |
| `{company}` | `REFRESH_COMPANY` | 시범 회사 (`kt cloud`) |
| `{collect_run}` | `REFRESH_COLLECT_RUN` | 수집 실행 ID. 레코드는 `data/work/incremental_collect/runs/<ID>/articles.json` |
| `{loop_dir}` | `REFRESH_LOOP_DIR` | 이 바퀴의 결과 폴더 `data/research/refresh_loop/<loop_id>` — `affected.json` 도 여기 |
| — | `REFRESH_STEP_REPORT` | 이 단계가 결과를 남길 JSON 경로 (선택, 폴더는 미리 만들어 둠) |
| — | `REFRESH_TOKEN_BUDGET_LEFT` | 이 바퀴에 남은 토큰 — `--token-budget`(기본 30만)에서 앞 단계들이 쓴 입력 + 출력 + 캐시 읽기 · 쓰기를 뺀 값 |

`REFRESH_STEP_REPORT` 에 남기는 형식 — 있는 것만 쓰면 된다:

```json
{"counts": {"input": 13, "engineering": 10}, "tokens": {"input": 0, "output": 0, "cache_read": 0, "cache_write": 0}, "human_touches": 0, "note": "..."}
```

- `counts` — "수집 13 → 기술 글 N → 영역에 붙음 M" 처럼 단계마다 들어오고 나간 건수
- `tokens` — API 응답의 `usage` 를 합친 값. 발표의 "회사 1곳 추가 비용" 을 실제 값으로 말한다
- `human_touches` — 사람이 직접 실행 · 붙여 넣기 · 고친 횟수 (인포그랩 손 실측 #248 과 같은 항목)

## 결과

| 위치 | 내용 | Git |
|---|---|---|
| `data/research/refresh_loop/<loop_id>/step_report.json` · `.md` | 단계별 결과 · 시간 · 토큰 · 건수 · 사람 손, 멈춘 곳 | 커밋 |
| `data/research/refresh_loop/<loop_id>/steps/NN-<key>.json` | 단계 스크립트가 남긴 원본 | 커밋 |
| `data/work/refresh_loop/<loop_id>/c_an_outputs/<회사>/<직무>.json` | ⑤ 가 다시 만든 제안 (⑥ 의 입력) | 제외 |
| `data/work/refresh_loop/<loop_id>/responses/` · `regenerate_summary.json` · `publish_summary.json` | ⑤ 모델 응답 원문 · ⑤ ⑥ 조합별 결과 | 제외 |

`step_report.json` 은 단계가 끝날 때마다 다시 쓴다 — 중간에 끊겨도 어디까지 왔는지 남는다.

## 멈추는 규칙

- 명령이 없거나(`not_ready`) 종료 코드가 0 이 아니면(`failed`) 멈추고, 뒤 단계는 `not_run` 으로 남긴다
- 토큰 한도는 바퀴 전체에 하나다. 앞 단계들이 다 쓰면 다음 단계를 시작하지 않는다(`budget_exceeded`)
- ⑧ 은 루프를 끝까지 거친 회사만 장부에 적는다. 수집 실행에 33곳이 다 있어도 나머지 회사의 글은 다음 수집에서 계속 새 글로 나온다. 다음 수집의 기준일도 회사마다 따로(그 회사의 마지막 수집일 − 7일)다
- `--ship` 은 ⑧ 까지 모두 `ok` 일 때만 돈다. 마지막 기록을 쓴 **뒤** 이 바퀴 폴더 · 영역 파일(`tech_blog_engineering_focus_29/`) · `data/published/` · 장부만 한 커밋으로 묶어 push 하고, 이 브랜치의 draft PR 이 없으면 만든다(preview 는 `vercel-deploy.yml` 이 자동). `steps.json` 의 단계로 두지 않는 것은, 단계로 두면 마지막 `step_report` 가 커밋에 빠지기 때문이다. main 에서는 돌지 않는다. **실행 중에는 다른 사람이 이 브랜치에 push 하지 않는다** — push 가 막히면 커밋은 로컬에 남는다
- 뒤 단계는 앞 단계 결과가 입력이고, ⑧ 장부는 **루프가 끝까지 돈 뒤에만** 써야 한다. 중간에 멈추면 다음 수집이 같은 글을 다시 새 글로 받아 이어 갈 수 있다
- ⑤ `regenerate_proposals.py` 는 근거 요약에 "기술 내용 없음" 표시가 있으면 2, 토큰 한도를 넘으면 3, 응답이 두 번 모두 검증을 못 넘으면 4 로 끝난다. 한도는 `REFRESH_TOKEN_BUDGET_LEFT` 가 있으면 그 값, 없으면 20만(전체 30만 − ③ 한도 10만)이다
  - 사용 정책 거부(`stop_reason: refusal`)는 형식 오류와 따로 센다. 근거 본문을 빼고 요약만 실어 다시 부르고, **마지막 응답까지 거부**면 그 조합만 "갱신 보류"(`held`)로 두고 다음 조합으로 간다. 요약만 실은 뒤 형식 오류로 끝나면 4 다
  - 근거가 다 빠져 만들 수 없는 조합은 `regenerate_summary.json` 에 `skipped` 로 적는다
  - **갱신**(`--mode incremental`)은 게시된 제안을 남기고, 근거가 모두 빠진 제안 자리와 새 글 몫(최대 2개)만 더한다. 기존 카드는 바꾸거나 빼지 않는다 — 페이지가 9월 상한(6)에 차 있어도 새 주제면 더하고(종류별 10장까지), 화면이 기본 4장만 보이고 나머지를 접는다. 새 글이 기존 카드를 뒷받침하면 카드 글은 그대로 두고 근거에만 보탠다(인용 보태기, quote 대조). 기본이 갱신이다 — kt cloud 2 · 라인플러스 3조합에서 처음부터 다시 쓰기(`--mode full`)는 그대로 남은 제안 0/50, 갱신은 49/50 이고 새 글을 인용한 카드는 14 · 10 이었다(`c-incr-1011-r3`)
- ⑥ `publish_refreshed.py` 는 영향받은 조합이 **모두 게시되거나 ⑤ 보류**일 때만 0 으로 끝난다. 대상이 0개면 "할 일 없음" 으로 0 이다. 게시 기준 미달 · ⑤ 가 건너뛴 조합이 하나라도 있으면 1 로 멈춘다 — 그 조합은 12개월 지난 근거나 이전 제안이 화면에 남기 때문이다. 커밋 · push · PR 은 하지 않는다 — ⑧ 장부까지 끝난 뒤 한 번에 한다
- 확인(2026-10-11, C): kt cloud 데이터·AI 를 실제 API 로 다시 만들어(약 60초 · 입력 7,909 + 캐시 쓰기 4,056 · 출력 8,715 토큰) 검증을 넘고, 임시 게시 폴더에 게시까지 됐다(분석 기간 오늘 기준 12개월 · `index.json` 근거 수 다시 셈)
- 확인(2026-10-11, A): 복제본 + 로컬 원격에서 가짜 단계로 — 한도 30만에 앞 단계가 25만 · 6만을 쓰면 둘째 단계가 남은 5만을 받고 셋째는 시작하지 않으며 `--ship` 도 커밋하지 않는다. 끝까지 ok 면 `--ship` 이 위 네 곳만 한 커밋으로 push 하고(관계없는 파일은 안 들어감), 커밋된 `step_report.md` 가 마지막 상태다. `final-1010` 을 `--only "kt cloud"` 로 장부에 합치면 1,044 + 13 = 1,057 건, 그 뒤 kt cloud 는 기준일 10/3 · 새 글 0, 토스는 기준일 9/12 그대로 · 새 글 9
- 확인(2026-10-11): ③ ~ ⑥ 을 가짜 명령으로 채운 시험 파일(`--steps`)로 ①② 건너뜀 → ⑧(`--dry-run`)까지 끝까지 이어지고, 단계별 토큰 · 건수가 표에 모인다. 빈 칸 · 실패에서 멈추는 것도 확인
