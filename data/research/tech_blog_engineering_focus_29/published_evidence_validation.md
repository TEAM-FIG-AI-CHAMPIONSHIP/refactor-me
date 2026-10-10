# 게시본 740건 전체 — 요약↔원문 근거 측정 (#241, C의 #251 요청)

C가 #251 리뷰(DaeunSon·meteorqz6)에서 부탁한 숫자 — "우리 요약이 원문에
근거하는가"를 표본(8+2 조합)이 아니라 **게시본 전체**로 보여준다. 표본은
#145 15조합·원문 확보 실패(#245)·토스를 일부러 뺐어서 "골라낸 숫자"라는
지적을 받을 수 있었다. 스크립트:
[`validate_published_evidence.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/validate_published_evidence.py)

    python pipeline/experiments/tech_blog_engineering_focus_29/scripts/validate_published_evidence.py

기준치는 `#247`에서 동결한 `GROUNDING_THRESHOLD = 0.56`, `MIN_HANGUL_RATIO = 0.04`.

## 결과

79개 조합, 블로그 evidence 인용 788건(중복 포함). **45개 글이 2~3개
조합에 걸쳐 중복 인용**돼서 초과분 48건이 생기고(788 − 48 = 740), 그만큼
빼면 **고유 글 740건**(팀이 쓰는 기준선 숫자와 같음)이다. 판정은 article_id
기준으로 한 번만 센다 — 같은 글이면 어느 조합에서 봐도 판정이 같다.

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

나머지 56개 조합은 전부 pass만 있다. **이 표는 조합 단위라 중복 인용된
글이 여러 줄에 걸쳐 나타난다** — 예를 들어 `d1d03db512975d07`(no_original)은
`com2us/data-ai`와 `com2us/mobile` 둘 다에 인용돼 두 줄에서 1건씩 잡힌다.
그래서 이 표의 fail·unknown 합(각 26·38)이 위 고유 글 기준(25·37)보다
1씩 많다 — 중복 인용된 글 중 fail 1개·unknown 1개가 있어서다. 스크립트
실행 시 이 대조("여러 조합에 걸쳐 인용된 글: 45개 ...")가 그대로 출력된다.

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

## 404 체크 — "404 링크는 근거에서 뺀다" (#240/#241 완료 기준)

같은 740건의 URL에 직접 요청을 보내 지금도 열리는지 확인했다. 스크립트:
[`check_dead_links.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_dead_links.py)

    python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_dead_links.py

| 상태 | 건수 |
|---|---:|
| alive | 689 |
| gone(404·410) | **0** |
| blocked(403·429) | 51 |
| error | 0 |

**죽은 링크(404·410)는 0건이다.** blocked 51건은 전부 두 도메인뿐이다
(`medium.com` 14건 — 당근·토스, `techblog.gccompany.co.kr` 37건 — 여기어때).
둘 다 "사람이 열면 되는데 봇은 막는" 이미 알고 있던 사이트다(#240 A 공유 —
requests엔 403, Playwright로는 열림). 새로 발견된 문제는 없다. 결과는
`dead_link_check.json`에 URL별로 남아 있다.

## 12개월 신선도 — "12개월이 지난 글은 근거에서 뺀다" (#240/#241 완료 기준)

게시본 evidence에는 `publishedAt`이 전부 비어 있어서, 글 HTML을 다시 열어
날짜를 확인했다 — census의 `repair_dates.resolve_real_date`(JSON-LD →
og:published_time → time 태그 → __NEXT_DATA__)를 그대로 재사용했다. 같은
블로그를 두 규칙으로 읽지 않기 위해서다. 스크립트:
[`check_freshness.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py)

    python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py

| 상태 | 건수 | 비율 |
|---|---:|---:|
| pass(12개월 이내) | 565 | 76.4% |
| fail(12개월 초과) | 26 | 3.5% |
| unknown(날짜 못 찾음) | 149 | 20.1% |

날짜 출처: JSON-LD 550 · `__NEXT_DATA__` 34 · `<time>` 6 · og:published_time 1.

**fail 26건은 전부 2025-09~10월 날짜다.** 버그가 아니라 **지금(2026-10-10
기준) 시점에 자연스럽게 생긴 결과**다 — 원래 수집 시점(window 종료
2026-09-18 전후)에는 12개월 안이었던 글이, 실행 시점이 그보다 늦어지면서
경계를 막 넘은 것이다. 다시 돌리면 날짜는 그대로지만 기준 시점(`as_of`)이
매번 "지금"이라, 시간이 더 지나면 fail이 늘어날 수 있다.

**unknown 149건(20.1%)은 8개 사이트에 집중**돼 있고, 합이 정확히
149다(새로 발견된 원인 없음):

| 사이트 | 건수 |
|---|---:|
| d2.naver.com(네이버) | 38 |
| toss.tech(토스) | 29 |
| oliveyoung.tech(CJ올리브영) | 23 |
| upstage.ai(업스테이지) | 18 |
| techblog.samsung.com(삼성) | 17 |
| tech.inflab.com(인프랩) | 11 |
| techtopic.skplanet.com(SK플래닛) | 9 |
| meetup.nhncloud.com(NHN Cloud) | 4 |

직접 열어 확인했다(`toss.tech`) — JS 렌더링 문제가 아니라 **JSON-LD·
og:published_time·`<time>`·`__NEXT_DATA__` 중 아무것도 응답 HTML에
없다.** Playwright로 다시 받아도 똑같다(이미 그렇게 시도했다 — 403이던
51건은 브라우저로 받았는데 그중에도 unknown이 있었다). sitemap `lastmod`는
신뢰하지 않기로 했으므로(#58·#62) 기본값으로 채우지 않고 **"모름"으로
정직하게 남긴다** — 탈락이 아니다.

## 결론

"요약이 원문에 근거하는지 아무도 확인하지 않았다"(#240 약점 2번)에 대한
답: **게시본 740건 중 678건(91.6%)이 확인됐다.** 표본이 아니라 전체
기준이라 "골라낸 숫자" 지적을 받지 않는다.

추가로 **죽은 링크는 0건**(404/#240/#241 완료 기준 — 할 게 없었음, 원래부터
없었음), **12개월 신선도는 565건(76.4%) 통과 · 26건(3.5%) 초과 · 149건
(20.1%) 날짜를 못 찾음**이다. 날짜를 못 찾은 149건은 8개 사이트에
집중됐고 전부 "이 방식으로는 날짜를 알 수 없다"는 같은 이유다 — 탈락이
아니라 모름이다.
