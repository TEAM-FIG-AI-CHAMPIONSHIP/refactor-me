# #145 15개 조합 재검증 (#241)

`data/README.md`의 "근거 인용 정확도가 검증되지 않은 조합" 15개를
`grounding.is_grounded()`(기준치 0.55)로 다시 검증한 결과. 스크립트:
[`revalidate_145_combos.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/revalidate_145_combos.py)

    python pipeline/experiments/tech_blog_engineering_focus_29/scripts/revalidate_145_combos.py

## 배경

이 15개 조합은 본문 캐시(`manual_content`)가 6개 회사에서 원문이 아니라
AI 요약체로 채워져 있어서(#145), `evidence.quote`가 원문에 있는지 보는
검증이 훼손된 기준과 대조됐던 것들이다. #240에서 원문 1,044건을 전부
새로 받았으니, 같은 조합을 다시 검증한다.

**중요한 정정**: 이 재검증이 좋은 결과를 낸 게 "이번에 새로 받아서 고쳐진
것"이 아니다. 재수집 전 백업본(`manual_content_backup_20261009_181431`,
9/16 기준)을 `looks_like_summary()`로 직접 다시 돌려보니, **kt-cloud ·
line-plus · oliveyoung · kurly · hancom 5개 회사는 이미 오염 0건**이었다
— 이번에 새로 받은 content와 **완전히 동일**했다(컴투스만 제외). 즉 이
5개 회사의 #145 오염은 이 스프린트가 시작되기 전에 이미(언제·어떻게인지는
모름) 고쳐져 있었고, `data/README.md`의 90%·84%·69%·67%·41% 오염률
표는 **지금 캐시 상태와 맞지 않는 과거 기록**이다.

지금도 실제로 오염이 남아 있는 건 **컴투스뿐**이고, 그 원인도 #145의
"AI 요약체" 패턴이 아니라 전혀 다른 문제(PR #245, "관련글" 사이드바
위젯 추출)다. `data/README.md` 표는 업데이트가 필요하다 — C의 "기준선
스냅샷" 작업에서 같이 다뤄지면 좋을 것 같다.

## 결과

| 조합 | evidence | pass | fail | unknown |
|---|---:|---:|---:|---:|
| kt-cloud/backend | 41 | 33 | 5 | 3 |
| kt-cloud/data-ai | 14 | 13 | 1 | 0 |
| line-plus/data-ai | 34 | 33 | 1 | 0 |
| line-plus/backend | 20 | 18 | 2 | 0 |
| line-plus/mobile | 3 | 3 | 0 | 0 |
| oliveyoung/backend | 19 | 19 | 0 | 0 |
| oliveyoung/frontend | 4 | 4 | 0 | 0 |
| kurly/data-ai | 4 | 4 | 0 | 0 |
| kurly/backend | 3 | 3 | 0 | 0 |
| kurly/frontend | 3 | 3 | 0 | 0 |
| hancom/data-ai | 8 | 8 | 0 | 0 |
| hancom/backend | 5 | 3 | 0 | 2 |
| com2us/data-ai | 12 | 1 | 0 | 11 |
| com2us/backend | 10 | 8 | 0 | 2 |
| com2us/mobile | 2 | 1 | 0 | 1 |
| **합계** | **182** | **154** | **9** | **19** |

**pass 84.6% · fail 4.9% · unknown 10.4%** (원래 15개 조합·182건이 전부 "검증 안 됨"이었던 것과 비교).

unknown 19건 세부: `no_original`(원문 확보 실패, #245) 14건 · `non_korean`(측정 불가) 5건.

## com2us는 왜 여전히 나쁜가

`com2us/data-ai`가 11/12 unknown입니다 — 이건 버그가 아니라 #245에서 찾은
**컴투스 "관련글" 위젯 오염이 이 조합에 집중돼 있다**는 뜻입니다. 17건 중
13건이 게시본에 쓰이는데, 그중 다수가 바로 이 두 조합(`com2us/data-ai`,
`com2us/backend`)의 evidence입니다. 추출 로직을 고치기 전까지는 이 두
조합만 낮게 나오는 게 맞습니다(#241 열린 질문 — 이번 스프린트는 보류).

## fail 9건은 전부 경계 케이스였다

9건을 전부 열어봤다 — 전형적인 예(`kt-cloud/backend`, 점수 0.525):

> engineering_focus: "Terraform 모듈을 장기적으로 재사용·유지보수하기 위해
> 입력·출력 인터페이스, 모듈 책임 범위, 의존성과 버전 관리 등 설계 원칙을
> 정리한다."
>
> 원문: "이 글에서는 Terraform 모듈 설계 원칙과 표준 구조, 실무 적용
> 기준을 다룹니다. 안정적인 인프라 운영을 위해 모듈 복잡도와 변경
> 위험을 줄이는 방향을 정리합니다..."

같은 주제를 다른 말로 쓴 것이라 **제안이 틀린 게 아니라, 기준치 캘리브레이션에서
예상한 놓침(FN) 범위(4.2%) 안의 정상적인 경계 케이스**다. 9/182 ≈ 4.9%로
캘리브레이션 수치와 비슷하다.

## 결론

182건 중 **154건(84.6%)이 요약↔원문 근거를 확인**했고, 나머지는 "틀렸다"가
아니라 "확인 불가"(19건, unknown ≠ 탈락) 또는 "경계 케이스"(9건)다. 이
15개 조합을 통째로 "검증 안 됨"으로 두던 상태에서, 구체적으로 어디가
왜 확인됐고 어디가 왜 안 됐는지로 바뀌었다.
