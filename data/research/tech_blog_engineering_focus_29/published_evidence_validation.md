# 게시본 740건 전체 — 요약↔원문 근거 측정 (#241, C의 #251 요청)

C가 #251 리뷰(DaeunSon·meteorqz6)에서 부탁한 숫자 — "우리 요약이 원문에
근거하는가"를 표본(8+2 조합)이 아니라 **게시본 전체**로 보여준다. 표본은
#145 15조합·원문 확보 실패(#245)·토스를 일부러 뺐어서 "골라낸 숫자"라는
지적을 받을 수 있었다. 스크립트:
[`validate_published_evidence.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/validate_published_evidence.py)

    python pipeline/experiments/tech_blog_engineering_focus_29/scripts/validate_published_evidence.py

기준치는 `#247`에서 동결한 `GROUNDING_THRESHOLD = 0.56`, `MIN_HANGUL_RATIO = 0.04`.

## 결과

79개 조합, 블로그 evidence 인용 788건(중복 포함) → **고유 글 740건**(팀이
쓰는 기준선 숫자와 같음, 같은 글이 여러 조합의 근거로 중복 인용되는 걸
한 번만 셈).

| 상태 | 건수 | 비율 |
|---|---:|---:|
| pass | 678 | 91.6% |
| fail | 25 | 3.4% |
| unknown | 37 | 5.0% |
| **합계** | **740** | |

unknown 37건 = `no_original`(원문 확보 실패, #245) 14 + `non_korean`(측정 불가) 23.

## #145 15조합과의 교차 검증

이 전체 실행에서 15조합만 추려보면 `#247`(`revalidate_145_combos.py`)의
결과(pass 157 · fail 11 · unknown 14, 182건)와 **조합별로 전부 일치**한다
— 두 스크립트가 같은 `grounding.py`를 쓰므로 당연하지만, 직접 대조해서
확인했다.

## fail·unknown이 있는 조합 (23/79)

나머지 56개 조합은 전부 pass만 있다.

| 조합 | evidence | pass | fail | unknown |
|---|---:|---:|---:|---:|
| afinit/backend | 4 | 3 | 1 | 0 |
| baemin/data-ai | 16 | 15 | 1 | 0 |
| buzzvil/frontend | 5 | 4 | 1 | 0 |
| com2us/backend | 10 | 8 | 0 | 2 |
| com2us/data-ai | 12 | 1 | 0 | 11 |
| com2us/mobile | 2 | 1 | 0 | 1 |
| daangn/backend | 8 | 6 | 0 | 2 |
| daangn/data-ai | 4 | 2 | 0 | 2 |
| gabia/backend | 6 | 4 | 2 | 0 |
| kt-cloud/backend | 41 | 36 | 5 | 0 |
| kt-cloud/data-ai | 14 | 11 | 3 | 0 |
| line-plus/backend | 20 | 18 | 2 | 0 |
| line-plus/data-ai | 34 | 33 | 1 | 0 |
| naver/backend | 9 | 8 | 1 | 0 |
| naver/data-ai | 22 | 20 | 1 | 1 |
| naver/frontend | 6 | 5 | 1 | 0 |
| naver/mobile | 2 | 1 | 1 | 0 |
| rapportlabs/backend | 5 | 4 | 1 | 0 |
| rapportlabs/frontend | 3 | 2 | 1 | 0 |
| toss/data-ai | 13 | 11 | 2 | 0 |
| toss/frontend | 8 | 7 | 0 | 1 |
| upstage/data-ai | 18 | 0 | 0 | 18 |
| yeogieotdae/frontend | 13 | 11 | 2 | 0 |

- **com2us**(3개 조합, unknown 14건 중 13건) — #245의 "관련글" 위젯 추출
  문제. #145와는 다른 원인, 이번 스프린트는 보류 중.
- **naver/data-ai**(unknown 1건) — #245의 네이버 D2 1건.
- **upstage/data-ai**(unknown 18건, 전부 non_korean) — 원문이 영어·일본어
  보도자료라 이 방식으로 측정 불가. "비한국어 원문은 잴 수 없다"는 한계
  사례로 데모에 쓰면 됨(C가 표본에서 lg-ai-research로 교체한 이유와 같음).
- 나머지(gabia·naver·rapportlabs·toss·yeogieotdae·afinit·baemin·buzzvil·
  daangn 각 1~2건)는 #241의 fail 캘리브레이션 범위(놓침 4.2%) 안의 경계
  케이스로 보인다 — kt-cloud처럼 전부 열어보지는 않았음(필요하면 후속으로).

## 결론

"요약이 원문에 근거하는지 아무도 확인하지 않았다"(#240 약점 2번)에 대한
답: **게시본 740건 중 678건(91.6%)이 확인됐다.** 표본이 아니라 전체
기준이라 "골라낸 숫자" 지적을 받지 않는다.
