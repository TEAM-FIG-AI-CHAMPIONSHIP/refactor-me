# number_table

#248(C) — #240 의 숫자 비교표를 만든다. 리허설(10/10 23:00)과 최종 실행(10/11 10:00) 뒤에 **같은 명령으로 다시 세서** 숫자를 확정하는 데 쓴다.

    python pipeline/experiments/number_table/build_number_table.py                 # 가장 최근 실행
    python pipeline/experiments/number_table/build_number_table.py --run <run_id>  # 특정 실행
    python pipeline/experiments/number_table/build_number_table.py --run <본 실행> --run <다시 돈 실행>  # 막힌 회사만 다시 돌렸을 때

입력은 모두 Git 에 있는 파일이라 원문(`data/work`)이 없어도 같은 결과가 나온다.

| 표 | 입력 | 담당 |
|---|---|---|
| 1. 제출 숫자 vs 현재 게시본 | `data/published` | 다시 셈 |
| 2. 게시본 근거 (고유 글) | `tech_blog_engineering_focus_29/stage_report.json` · `grounding_check.json` · `dead_link_check.json` · `freshness_check.json` | B (#261 · #262) |
| 3. 새 글 | `incremental_collect/runs/<run_id>.json` | A 수집 (#243) + B 검증 (#249) |

출력: `data/research/number_table/number_table.md` · `.json`

## 집계 규칙 (#248)

- 상태별(`pass` · `fail` · `unknown`) 표가 기준이다. 이유별 표는 한 글에 이유가 여러 개 붙을 수 있어 합계가 더 클 수 있다
- `unknown` 은 분모에 넣고, 통과 비율은 `pass / (pass + fail)` 로 따로 낸다
- 게시본 근거 표(요약 ↔ 원문 포함)와 새 글 표(추출 · 요약체 · 신선도 · 404 만)를 나눈다. 새 글 표에는 `non_korean` 칸을 따로 둔다

## 대조

숫자 확정을 위해 출처끼리 맞는지 확인하고, 어긋나면 표 아래 "대조" 에 ⚠️ 로 적는다.

- A 의 수집 건수(새 글 + 확인 필요) = B 의 검증 건수(`pass + fail + unknown`), 회사마다
- B 의 단계 리포트 = 글 단위 판정 파일(`grounding_check.json` · `dead_link_check.json` · `freshness_check.json`)을 다시 센 값

수집 중 예외가 난 회사(`error`)와 글 목록(RSS · sitemap)을 아예 못 받은 회사(`strategy: none`)는 "새 글 0" 과 섞이지 않게 `⚠️ 수집 중 오류` · `⚠️ 막힘(403)`(#270 `blocked_status`) · `⚠️ 글 목록 못 받음` 으로 따로 표시하고 대조에도 올린다. 오류 난 회사 때문에 나머지 회사의 검증 칸이 꺼지지 않는다.

기본값(가장 최근 실행)은 `--only` 로 일부만 돈 실행을 집을 수 있다. 실행의 회사 수가 수집 설정(`incremental_collect/config/companies.json`)보다 적으면 대조에 ⚠️ 로 적는다. **리허설 · 최종 실행에서는 `--run <run_id>` 로 본 실행을 지정한다.**

`stage_report.json`(#262)이 없거나 칸 이름이 바뀌어 못 읽으면 요약 ↔ 원문 단계 표 없이 404 · 신선도만 낸다. 검증(#249) 이전 형식의 실행 요약은 상태 칸을 `-` 로 둔다.

`--run` 을 여러 번 주면 **뒤의 실행이 같은 회사를 덮어쓴다**. 막힌 회사만 `--only` 로 다시 돌린 실행(#270)을 본 실행에 합칠 때 쓴다. 요약만 합치고 원문 레코드는 손대지 않으며, 덮어쓴 회사는 표와 대조에 적는다.
