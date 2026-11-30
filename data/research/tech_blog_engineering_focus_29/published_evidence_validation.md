# 게시본 740건 전체 — 요약↔원문 근거 측정 (#241, C의 #251 요청)

C가 #251 리뷰(DaeunSon·meteorqz6)에서 부탁한 숫자 — "우리 요약이 원문에
근거하는가"를 표본(8+2 조합)이 아니라 **게시본 전체**로 보여준다. 표본은
#145 15조합·원문 확보 실패(#245)·토스를 일부러 뺐어서 "골라낸 숫자"라는
지적을 받을 수 있었다. 스크립트:
[`validate_published_evidence.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/validate_published_evidence.py)

    python pipeline/experiments/tech_blog_engineering_focus_29/scripts/validate_published_evidence.py

기준치는 `#247`에서 동결한 `GROUNDING_THRESHOLD = 0.56`, `MIN_HANGUL_RATIO = 0.04`.

> **11/30 갱신 (#359)** — 원문 확보 실패(`no_original`)로 빠졌던 14건(컴투스 13 · 네이버 D2 1)을 다시 받아 대조했다. 컴투스는 "관련글" 영역이, 네이버는 Next.js 페이지 데이터에만 있는 본문이 원인이었고 #357 에서 고친 본문 추출로 모두 받았다([`recheck_fetch_exclusions.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/recheck_fetch_exclusions.py)). 14건은 pass 13 · fail 1 이다. 지금 숫자는 **pass 691 · fail 26 · unknown 23(전부 `non_korean`)**, 대표 비율 **96.4%(691/717)**, 전체 740건 기준 93.4% 다. 예전에 원문을 받아 둔 사람은 캐시에 위젯 본문이 남아 있으니, 원문 대조를 다시 돌리기 전에 `recheck_fetch_exclusions.py --refresh-cache` 를 한 번 돌린다(남아 있으면 `validate_published_evidence.py` 가 멈춘다). 아래 본문은 10/10 기록이다.

## 결과

79개 조합, 블로그 evidence 인용 788건(중복 포함). **45개 글이 2~3개
조합에 걸쳐 중복 인용**돼서 초과분 48건이 생기고(788 − 48 = 740), 그만큼
빼면 **고유 글 740건**(팀이 쓰는 기준선 숫자와 같음)이다. 판정은 article_id
기준으로 한 번만 센다 — 같은 글이면 어느 조합에서 봐도 판정이 같다.

| 상태 | 건수 | 비율(전체 740건 기준) |
|---|---:|---:|
| pass | 678 | 91.6% |
| fail | 25 | 3.4% |
| unknown | 37 | 5.0% |
| **합계** | **740** | |

**대표 비율은 96.4%(678/703)다** — #240/C(#251)의 집계 규칙("`unknown`은
분모에는 넣되 통과·탈락 비율에서는 뺀다")대로, 측정 불가 37건을 뺀
**측정 가능한 703건 중 pass 678건**으로 낸다(meteorqz6 리뷰, PR #261).
91.6%는 "전체 740건 중"이라는 다른 질문의 답이라 같이 적어 두되, 발표·
질문 답변에는 96.4%를 대표 숫자로 쓴다.

unknown 37건 = `no_original`(원문 확보 실패, #245) 14 + `non_korean`(측정 불가) 23.

글 단위 판정(article_id → `status`·`reason`·`score`, 본문 없음)은
`grounding_check.json`에 커밋돼 있다 — 404·신선도 체크처럼 다른 사람도
원문 없이 이 결과를 그대로 읽을 수 있다(`stage_report.py`가 이 셋을
합친다, ehlung·meteorqz6 리뷰, PR #262).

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

**blocked 51건도 실제로는 살아 있다.** 아래 "12개월 신선도" 체크가 이
51건을 Playwright로 다시 받았는데, **51/51건 전부 날짜까지 찾아졌다**
(50건 날짜 확인 + 1건만 12개월 초과, `unknown` 0건) — 봇만 막혔을 뿐
페이지 자체는 살아 있다는 뜻이다(meteorqz6 리뷰, PR #261).

리다이렉트를 고려해도 결과가 같다 — meteorqz6님이 740건을 다시 요청해
최종 주소를 비교했고, **주소가 바뀐 글 0건**(200 689·403 51, 이 PR과
동일)을 확인했다.

**소프트 404(200인데 실제로는 없는 글)도 대조했다.** 처음엔 HTTP 상태
코드만 봤는데(위), ehlung님이 #251의 방법(블로그마다 없는 주소를 열어
둔 화면과 본문 대조)으로 740건을 재검사했다 — 없는 주소에 200을 주는
블로그 4곳(`d2.naver.com`·`techblog.samsung.com`·`tech.inflab.com`·
`library.gabia.com`, 75건 후보)을 전부 열어 **404 화면과 닮은 글 0건·
본문이 빈 글 0건**을 확인했다(#261 리뷰, ehlung). "죽은 링크 0건"은
소프트 404까지 봐도 맞다.

## 12개월 신선도 — "12개월이 지난 글은 근거에서 뺀다" (#240/#241 완료 기준)

게시본 evidence에는 `publishedAt`이 전부 비어 있어서, 글 HTML을 다시 열어
날짜를 확인했다 — census의 `repair_dates.resolve_real_date`(JSON-LD →
og:published_time → time 태그 → __NEXT_DATA__)를 그대로 재사용했다. 같은
블로그를 두 규칙으로 읽지 않기 위해서다. HTML에서 못 찾으면 census 1차
수집의 **RSS 출처**(`discovered_by`에 `rss`) `published_at`으로 보완한다
— sitemap `lastmod`는 신뢰 안 하므로(#58·#62) RSS만 쓴다(meteorqz6
리뷰, PR #261). 스크립트:
[`check_freshness.py`](../../../pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py)

    python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py --as-of 2026-10-10

**두 가지 다른 질문을 같이 본다** — "지금도 신선한가"(오늘 기준 12개월,
실행 시점마다 바뀜)와 "수집 규칙이 지켜졌나"(게시본 window 2025-09-18~
2026-09-18 기준, 고정값). `--as-of`로 기준일을 고정할 수 있다(최종
실행·A·C가 같은 날짜를 쓰기 위함, #78 원칙).

| 기준 | pass | fail | unknown | 대표 비율(측정 가능한 것 중) |
|---|---:|---:|---:|---:|
| 오늘(2026-10-10) 기준 12개월 | 649 | 27 | 64 | **96.0%** (649/676) |
| 게시본 window 기준 | 675 | 1 | 64 | **99.9%** (675/676) |

날짜 출처: JSON-LD 550 · RSS 보완 85 · `__NEXT_DATA__` 34 · `<time>` 6 ·
og:published_time 1. RSS 보완(census 1차 수집 재사용)으로 unknown이
149 → 64건으로 줄었다.

**오늘 기준 fail 27건은 전부 2025-09~10월 날짜다.** 버그가 아니라
**지금(2026-10-10) 시점에 자연스럽게 생긴 결과**다 — 수집 시점엔 12개월
안이었던 글이 실행 시점이 늦어지며 경계를 넘었다(A의 증분 수집으로
갱신하는 이유). `--as-of`를 고정해도 날짜 자체는 안 바뀌므로, 더 늦게
돌리면 fail이 더 늘 수 있다 — 최종 실행(10/11)에서는 그날로 고정해서
B·A·C가 같은 숫자를 쓴다.

**window 기준 fail은 1건뿐이다** — `tech.hancom.com/post-llm/`, 날짜
2025-09-17. **직접 원문을 열어 확인했다** — 타임존 버그가 아니라
`"datePublished": "2025-09-17T09:00:00+09:00"`, 즉 **window 시작일
(9/18)보다 하루 일찍 실제로 발행된 글**이다. 수집 규칙은 거의 완벽하게
지켜졌다(675/676).

**RSS 보완 후 unknown 64건은 4개 사이트로 줄었다** — 원래 8개 중
oliveyoung.tech·techblog.samsung.com·tech.inflab.com·techtopic.skplanet.com
4곳은 RSS로 전부 채워졌다:

| 사이트 | 건수 |
|---|---:|
| d2.naver.com(네이버) | 25 |
| toss.tech(토스) | 20 |
| upstage.ai(업스테이지) | 18 |
| meetup.nhncloud.com(NHN Cloud) | 1 |
| **합계** | **64** |

`toss.tech`를 직접 열어 확인했다 — JS 렌더링 문제가 아니라 JSON-LD·
og:published_time·`<time>`·`__NEXT_DATA__` 중 아무것도 응답 HTML에
없고, census 수집에도 이 글들은 없어 RSS로도 못 채운다. Playwright로
받아도 같다(403이던 51건을 브라우저로 받았는데 그중에도 unknown이
있었다). sitemap `lastmod`는 신뢰하지 않으므로(#58·#62) 기본값으로
채우지 않고 **"모름"으로 정직하게 남긴다** — 탈락이 아니다.

## 결론

"요약이 원문에 근거하는지 아무도 확인하지 않았다"(#240 약점 2번)에 대한
답: **대표 비율 96.4%(678/703, 측정 가능한 것 중)** — #240/C(#251)의
집계 규칙대로 측정 불가 37건을 뺀 숫자다(전체 740건 기준으로는 91.6%).
표본이 아니라 전체 기준이라 "골라낸 숫자" 지적을 받지 않는다.

추가로 **죽은 링크는 0건**(블로킹된 51건도 브라우저로는 전부 열림),
**12개월 신선도는 오늘 기준 96.0%(649/676) · 게시본 window 기준 99.9%
(675/676)** 통과다. 날짜를 못 찾은 64건(RSS 보완 후)은 8개 사이트에
집중됐고 전부 "이 방식으로는 날짜를 알 수 없다"는 같은 이유다 — 탈락이
아니라 모름이다.
