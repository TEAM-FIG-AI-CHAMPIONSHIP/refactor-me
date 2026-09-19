# 게이트 진단 스크립트 — `#150`

`#150`(engineering_focus 게이트가 근거의 52%를 버리는 문제)을 **재현하고
수정 전후를 비교**하기 위한 스크립트 모음입니다. 일회성 분석이 아니라,
게이트 동작을 바꾸기 전후로 같은 수치를 뽑아 비교하는 용도입니다.

## 배경 요약

`proposal_validator.py`의 `validate_proposal`은 근거 인용을 3단으로 거릅니다.

| 레이어 | 검사 | 판정 근거 |
|---|---|---|
| 1 | `unknown_article_id` | 코퍼스에 있는 article인가 |
| 2 | `invalid_engineering_focus` | **`title` 토큰이 `engineering_focus`에 얼마나 겹치는가** |
| 3 | `quote_not_grounded` | quote가 실제 `engineering_focus`에 있는가 |

문제는 레이어 2입니다. `is_engineering_focus_valid(ev)`는 인자로 **코퍼스
항목만** 받고 `quote`도 `proposal`도 보지 않습니다. 즉 모델이 지어냈는지를
판정할 수 없고, **코퍼스의 품질**만 봅니다. 그런데 결과는 제안의 근거를
떨어뜨리는 데 쓰입니다 — 제안이 코퍼스의 결함 때문에 벌을 받는 구조입니다.

## 실행

전부 저장소 루트에서 인자 없이 돌립니다. `PYTHONPATH`는 필요 없습니다.

```bash
python3 pipeline/experiments/c_an_generation/diagnostics/audit_corpus_titles.py
python3 pipeline/experiments/c_an_generation/diagnostics/owner_exposure.py
python3 pipeline/experiments/c_an_generation/diagnostics/measure_gate_false_positives.py
python3 pipeline/experiments/c_an_generation/diagnostics/negative_control.py
python3 pipeline/experiments/c_an_generation/diagnostics/measure_repair_gain.py
```

| 스크립트 | 답하는 질문 | 입력 |
|---|---|---|
| `audit_corpus_titles.py` | 왜 탈락하나? 원인 4종을 회사별로 | 코퍼스만 |
| `owner_exposure.py` | 누가 얼마나 영향받나? 담당자별 탈락률 | 코퍼스만 |
| `measure_gate_false_positives.py` | 탈락한 것 중 진짜 틀린 건 몇 개? | **로컬 응답 필요** |
| `negative_control.py` | 레이어 2를 빼도 안전한가? | **로컬 응답 필요** |
| `measure_repair_gain.py` | title을 고치면 해결되나? | 코퍼스만 |

앞의 둘과 마지막은 git에 있는 데이터만 쓰므로 누구나 바로 돌아갑니다.
가운데 둘은 `data/work/c_an_generation/manual_prompts/responses/`(gitignored)를
읽으므로 **자기가 돌린 조합만** 집계됩니다. 각자 담당분으로 실행하면
본인 수치가 나옵니다.

## 측정 당시 결과 (2026-09-17, 예령 담당 22개 응답 기준)

- 코퍼스 1,044개 중 **545개(52%)** 가 레이어 2에서 탈락
- 담당자 5명 **전원** 영향 — 탈락률 33~69%
- 레이어 2가 버린 **164개 전부**가 레이어 3(quote)은 통과 → 오탐
- 레이어 2 OFF 상태에서 오염을 주입하면 레이어 3이 **72~82%** 적발
- title을 완전히 복구해도 48% → **56%** (8%p)

수치는 코퍼스와 응답이 바뀌면 달라집니다. 비교할 때는 같은 시점의 값끼리
보세요.

## 주의

- `negative_control.py`는 오염을 **메모리에서만** 주입합니다. 응답 파일은
  건드리지 않습니다.
- `measure_gate_false_positives.py`의 "완화"는 `min_title_overlap=0.0`으로
  레이어 2를 사실상 끈 상태이지, 레이어 1·3은 그대로입니다.
- 이 스크립트들은 진단용이라 파이프라인 실행 경로에 들어가지 않습니다.
