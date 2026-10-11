# refresh_loop

#274 — 갱신 루프 한 바퀴(새 글 → 요약 → 영역 → 제안 → 게시)를 **명령 하나로 순서대로** 잇는다.

    # 13:00 실제 실행 — 공식 숫자(final-1010)를 다시 돌리지 않고 그 레코드로 시작
    python pipeline/experiments/refresh_loop/run_refresh_loop.py --company "kt cloud" --use-run final-1010 --loop-id kt-cloud-1011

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
| ⑥ | `publish` | 게시 · 로컬 PR | C |
| ⑧ | `update_seen` | 본 글 장부 갱신 | A |

⑦ 을 ⑤ 앞에 둔다 — 빠진 뒤의 근거로 제안을 다시 만들어야 한다.

**자기 단계의 명령은 `steps.json` 의 `command` 에 채운다.** `null` 이면 그 자리에서 멈춘다. 실행 명령 코드는 고치지 않아도 된다.

## 단계 스크립트가 받는 것

명령 안의 `{자리}` 가 바뀌고, 같은 값이 환경변수로도 들어간다.

| 자리 | 환경변수 | 값 |
|---|---|---|
| `{python}` | — | 실행 명령을 돌린 파이썬 |
| `{company}` | `REFRESH_COMPANY` | 시범 회사 (`kt cloud`) |
| `{collect_run}` | `REFRESH_COLLECT_RUN` | 수집 실행 ID. 레코드는 `data/work/incremental_collect/runs/<ID>/articles.json` |
| `{loop_dir}` | `REFRESH_LOOP_DIR` | 이 바퀴의 결과 폴더 `data/research/refresh_loop/<loop_id>` — `affected.json` 도 여기 |
| — | `REFRESH_STEP_REPORT` | 이 단계가 결과를 남길 JSON 경로 (선택, 폴더는 미리 만들어 둠) |

`REFRESH_STEP_REPORT` 에 남기는 형식 — 있는 것만 쓰면 된다:

```json
{"counts": {"input": 13, "engineering": 10}, "tokens": {"input": 0, "output": 0, "cache_read": 0}, "human_touches": 0, "note": "..."}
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
- 뒤 단계는 앞 단계 결과가 입력이고, ⑧ 장부는 **루프가 끝까지 돈 뒤에만** 써야 한다. 중간에 멈추면 다음 수집이 같은 글을 다시 새 글로 받아 이어 갈 수 있다
- ⑤ `regenerate_proposals.py` 는 근거 요약에 "기술 내용 없음" 표시가 있으면 2, 토큰 한도를 넘으면 3, 응답이 두 번 모두 검증을 못 넘으면 4 로 끝난다. 한도는 `REFRESH_TOKEN_BUDGET_LEFT` 가 있으면 그 값, 없으면 20만(전체 30만 − ③ 한도 10만)이다
- ⑥ `publish_refreshed.py` 는 게시 기준을 넘은 조합이 하나도 없으면 1 로 끝난다(화면이 그대로라 이어진 것이 아니다). 커밋 · push · PR 은 하지 않는다 — ⑧ 장부까지 끝난 뒤 한 번에 한다
- 확인(2026-10-11, C): kt cloud 데이터·AI 를 실제 API 로 다시 만들어(약 60초 · 입력 7,909 + 캐시 쓰기 4,056 · 출력 8,715 토큰) 검증을 넘고, 임시 게시 폴더에 게시까지 됐다(분석 기간 오늘 기준 12개월 · `index.json` 근거 수 다시 셈)
- 확인(2026-10-11): ③ ~ ⑥ 을 가짜 명령으로 채운 시험 파일(`--steps`)로 ①② 건너뜀 → ⑧(`--dry-run`)까지 끝까지 이어지고, 단계별 토큰 · 건수가 표에 모인다. 빈 칸 · 실패에서 멈추는 것도 확인
