# incremental_collect

#240 — 선정 33곳 기술블로그에서 **새 글만** 모으는 실행 명령을 만든다.

## 1단계: 접근 확인 (`scripts/probe_access.py`)

수집은 하지 않고, 회사마다 홈 · RSS · robots/sitemap · 글 1편에 요청을 보내
응답 코드와 차단 신호(403 · 429 · Cloudflare 챌린지)만 기록한다. 같은 스크립트를
로컬과 GitHub Actions 러너(`.github/workflows/collect-probe.yml`)에서 돌려 비교하면
러너 IP 에서만 막히는 곳이 드러난다. 그 결과로 완전 자동(Actions)과 반자동(로컬 실행)을 정한다.

    python pipeline/experiments/incremental_collect/scripts/probe_access.py --label local --out probe-local.json

판정

| 값 | 뜻 |
|---|---|
| `ok` | 피드와 글 본문 모두 200 |
| `feed_only` | 피드는 되지만 글 본문 확인 못 함 |
| `blocked` | 홈 · 피드 · 글 본문 중 하나가 403/429 이거나 챌린지 |
| `js_render_suspect` | 피드 없음 + 홈 HTML 에 하위 링크가 거의 없음 (JS 렌더 의심) |
| `sitemap_only` | 피드 없음, sitemap 은 열림 |
| `unreachable` | 그 밖 |

RSS 후보 주소 규칙은 census 수집기(`tech_blog_company_role_census/scripts/collect.py`)의 것을 그대로 쓴다.
의존성은 `tech_blog_company_role_census/requirements.txt` 와 같다. 2단계의 브라우저 재시도에는 `playwright` 가 더 필요하다(`pip install playwright && python -m playwright install chromium`). 새 가상환경에서 `trafilatura` import 가 `lxml_html_clean` 때문에 실패하면 `pip install lxml_html_clean` 을 더 한다.

브라우저가 설치되지 않았거나 띄우지 못하면 안내만 하고 재시도 없이 수집을 계속한다.

결과: `data/research/incremental_collect/access_probe.md`

## 2단계: 새 글 수집 (`scripts/run_incremental.py`)

    python pipeline/experiments/incremental_collect/scripts/run_incremental.py
    python pipeline/experiments/incremental_collect/scripts/run_incremental.py --only "CJ올리브영" --no-content

```
① config/companies.json 에서 회사 읽기     회사 하나가 한 줄 — 새 회사도 한 줄 추가로 끝
② RSS 로 글 목록 받기                    census collect.py 의 collect_rss
③ RSS 가 없거나 기준일까지 못 닿으면 sitemap   census collect_round2.py 의 함수
④ 이미 본 글 / 새 글 / 확인 필요로 나누기
⑤ 새 글만 본문 추출                      #146 charset 보정 · 실패하면 브라우저(Playwright)로 재시도
⑥ B 의 검증을 레코드마다 붙이기          career_compass_pipeline.collected_article_validation
⑦ data/work 에 레코드, data/research 에 요약
```

- **이미 본 글**: `data/research/tech_blog_engineering_focus_29/group*_areas.json` 의 영역 근거 1,044건 + **본 글 장부**(`data/research/incremental_collect/seen_articles.json`, 아래 3단계). `article_id`(URL sha256 앞 16자)로 대조한다. 회사와 상관없이 전체와 대조해서, config 에서 회사 표기만 바꿔도 기존 글이 새 글로 되살아나지 않는다.
- **새 회사**: 이름이 기준선에 없고, 기준선 글 중 같은 (호스트, 첫 경로) 가 없을 때만 새 회사로 본다. 첫 경로까지 보는 건 medium.com/daangn 과 medium.com/miridih 처럼 호스트를 나눠 쓰는 블로그를 가르기 위해서다.
- **블로그 주소가 리다이렉트되면** 최종 주소로 바꿔 수집한다(래블업 `/category/engineering` → `/engineering`). sitemap 글을 "이 블로그 아래인가" 로 거를 때 원래 주소를 쓰면 전부 걸러지기 때문이다. RSS 도 sitemap 도 못 찾으면 요약 비고에 "URL 확인" 을 남긴다.
- **기준일**: 기존 회사는 `--since`. 주지 않으면 장부의 마지막 수집일 - 7일, 장부가 없으면 2026-09-12(첫 수집 #30 의 하루 전). 기준선에 글이 없는 회사(새로 추가한 회사)는 최근 12개월. 지난번에 본문을 못 받은 글(장부 `retry`)은 기준일과 상관없이 다시 시도한다.
- **날짜를 모르는 글**은 글 HTML 에서 게시일을 다시 읽는다(`repair_dates.resolve_real_date` — JSON-LD → og → time → `__NEXT_DATA__`). 거기도 없으면 버리지 않고 `needs_review`. sitemap `lastmod` 는 믿지 않는다(#58 · #62).
- **본문**은 requests 로 먼저 받는다. 300자가 안 되면 페이지 안의 Next.js 데이터(`self.__next_f`)에 든 본문 HTML 을 먼저 본다(네이버 D2, #357). 그래도 비어 있거나 403 이면 브라우저(Playwright)로 한 번 더 받는다. 함수는 `fetch_article_content.py` 의 `fetch_via_playwright` 를 그대로 쓴다. playwright 가 없으면 재시도 없이 넘어간다(`--no-browser` 로 끌 수 있다).
- **본문이 아닌 것**: 300자를 넘겨도 사이드바 위젯을 뽑은 경우가 있다(#245, 컴투스 "관련글"). 같은 회사 글 두 편의 본문 단어 집합이 60% 이상 겹치면 `not_article` 로 바꾼다. 위젯끼리는 0.80 이상, 서로 다른 글은 0.21 이하였다. 판정은 `career_compass_pipeline.near_duplicates` 가 하고(B 도 같은 함수를 쓴다), **이전 실행에서 위젯으로 판정된 본문과도 대조**해 한 번만 나온 위젯도 잡는다. 그 전에, 추출 결과의 낱말 90% 이상이 관련글 영역(class · id 에 `related` 가 든 요소)에 있으면 그 영역을 빼고 다시 뽑는다(`career_compass_pipeline.related_sections`, #357). 늘 빼지 않는 것은 본문을 잘 뽑던 글도 결과가 바뀌어서다. 글 제목(`<h1>`)을 품은 요소는 관련글 영역으로 보지 않는다. 본문을 감싸는 틀의 class 에 `related` 가 들어 있으면 틀 전체가 잡히기 때문이다(#358 리뷰). 2026-11-27 컴투스 기술 글 10건 중 8건이 이렇게 본문을 되찾았고, 다른 26곳 73건에서는 한 번도 걸리지 않았다.
- **검증**: 레코드마다 B 의 `validate_collected_article` 결과를 `validation` 에 붙인다(`pass` · `fail` · `unknown` + `reasons`). 이 단계 레코드에는 요약(engineering_focus)이 없어 요약 ↔ 원문 대조는 들어가지 않는다 — 추출 상태 · 비한국어 · 요약체 · 12개월 · 404 만 본다.
- HTML 에서 확인한 게시일은 `data/work/incremental_collect/date_cache.json` 에 남겨 다음 실행부터 다시 열지 않는다.

출력

| 위치 | 내용 | Git |
|---|---|---|
| `data/work/incremental_collect/runs/<run_id>/articles.json` | 레코드 (원문 포함) | 제외 |
| `data/work/incremental_collect/runs/<run_id>/report.json` | 회사별 리포트 | 제외 |
| `data/research/incremental_collect/runs/<run_id>.md` · `.json` | 요약 (원문 없음) | 커밋 |

### 글 레코드 형식 (초안 — #240 23:00 회의에서 B 와 확정)

| 필드 | 뜻 |
|---|---|
| `article_id` | URL sha256 앞 16자. 게시본 근거 id 는 `ev-{article_id}` |
| `company` · `blog_url` · `url` · `title` | |
| `published_at` | ISO 8601 (UTC). 모르면 `null` |
| `date_source` | `rss` · `html:json_ld` · `html:og_published_time` · `html:time_tag` · `html:next_data` · `null` |
| `sitemap_lastmod` | sitemap 이 준 값 (참고용, 판정에 쓰지 않음) |
| `discovered_by` | `["rss"]` · `["sitemap"]` |
| `status` | `new` · `needs_review` |
| `http_status` · `extraction` | 본문 요청 결과. `ok` · `short`(300자 미만) · `blocked`(403/429) · `gone`(404/410, 죽은 링크) · `failed` · `not_article`(위젯 등 본문이 아님) |
| `fetched_by` | `requests` · `playwright` |
| `content` · `content_length` · `content_hash` · `fetched_at` | 본문 (`new` 이고 추출된 것만) |
| `validation` | `{"status": "pass" \| "fail" \| "unknown", "reasons": [...]}` — 코드 목록은 `collected_article_validation.py` |

B 의 검증은 ⑥ 에서 이 레코드를 받아 `validation` 을 덧붙인다(#246).

### 알려진 한계

- 기준선은 "수집한 전체" 가 아니라 "영역 근거로 남은 글" 이다. 기준일 이후 글은 기준선에 있을 수 없으므로 판정에는 문제가 없지만, 새 글에는 비기술 글도 섞인다 — 기술글 · 직무 분류는 다음 단계 몫이다.
- 업스테이지: 글 HTML 에 게시일 메타가 없어 `needs_review` 로 남는다.
- 네이버(D2) · 카카오 · NHN Cloud 는 JS 로 그려져 `requests` 로는 본문이 비고, 당근 · 여기어때는 `requests` 에 403 을 준다. 다섯 곳 모두 브라우저로는 열린다(로컬, 20/20). 브라우저 재시도는 한 건에 15초 안팎이라 느리다.
- 회사 피드에 비기술 글(게임 리뷰 · 행사)이 섞이는 곳이 있다. 걸러 내는 것은 분류 단계 몫이다. 컴투스는 사이트 전체 피드 대신 기술 분류 피드(`/category/tech/feed/`)를 `rss_url` 로 둔다(#357). 기준선의 컴투스 근거도 모두 `/tech/` 글이다.
- `not_article` 은 같은 실행이나 이전 실행에 짝이 있어야 잡힌다. 처음 보는 종류의 위젯이 한 번만 나오면 `ok` 로 남는다 — 컴투스의 `/life/` · `/content/` 위젯 2건은 이전 실행의 `/tech/` 위젯과 내용이 달라 아직 남는다(2026-10-10 시험).
- `requests` 의 timeout 은 "응답이 멈춘 시간" 이라 서버가 본문을 조금씩 흘려보내면 오래 붙잡힐 수 있다(2026-10-10 GS리테일 한 요청 585초). 블로그 주소 확인은 본문을 받지 않고, 글 본문 · 게시일을 받는 요청은 전체 30초(`TOTAL_TIMEOUT`)에서 자른다. 브라우저 재시도는 Playwright 의 페이지 제한(30초)을 따른다.
- **위젯 판정은 이전 실행을 기준으로 삼는다.** 한 번 `not_article` 로 잘못 판정된 진짜 글(예: 도입부가 많이 겹치는 연재물)은 그 본문이 다음 실행부터 기준이 돼, 같은 연재의 다른 편도 혼자 걸릴 수 있다. 되돌리려면 그 실행의 `data/work/incremental_collect/runs/<run_id>/` 를 지운다. `data/work` 는 사람마다 다르니 같은 입력에도 기준이 다를 수 있다(#249 리뷰).
- **IP 에 따라 일시적으로 막는 블로그가 있다.** 우아한형제들은 Cloudflare 가 요청하는 IP 의 평판에 따라 홈 · RSS 까지 403 을 준다 — 같은 시각 다른 컴퓨터에서는 200 이었고, 브라우저 요청도 403 이었다(#39, 2026-10-10). 글 목록을 하나도 못 받은 회사는 홈의 응답 코드를 한 번 더 보고, 403 · 429 면 요약 비고에 "블로그가 요청을 막음" 으로 따로 적는다(`blocked_status`). 그때는 잠시 뒤 `--only "<회사>"` 로 그 회사만 다시 돌리고, 짧은 시간에 다른 크롤링을 몰아 돌리지 않는다.
- **요청 방식으로 막는 블로그도 있다.** 2026-11-27 에는 우아한형제들이 같은 컴퓨터에서 requests 에는 홈 · RSS · 글 모두 403, 브라우저에는 200 을 줬다. 그래서 RSS 를 못 받았고 홈이 403 · 429 면 RSS 를 브라우저로 한 번 더 받는다(`BrowserGetter`, #357). 요약 비고에 "RSS 를 브라우저로 받음" 으로 적힌다. 브라우저를 끄면(`--no-browser` · `--no-content`) 이 재시도도 하지 않는다.
- 404 · 410(`gone`)은 브라우저로 다시 받지 않는다. 다만 없는 주소에도 **200** 과 404 화면을 주는 블로그(인프랩 등)는 상태 코드로 못 잡는다 — C 의 비교(#251)가 쓴 "없는 주소 화면과 대조" 를 공유 함수로 옮길 후보다.

## 3단계: 본 글 장부 갱신 (`scripts/update_seen.py`, #274 ⑧)

    python pipeline/experiments/incremental_collect/scripts/update_seen.py --run <run_id> --dry-run
    python pipeline/experiments/incremental_collect/scripts/update_seen.py --run <run_id>

영역 근거만 "이미 본 글" 로 세면, ③ 요약에서 걸러진 홍보 글이나 ④ 에서 영역에 안 붙은 글이 다음 수집에 또 새 글로 나온다. 그래서 장부를 영역 파일과 따로 둔다. 판정은 `career_compass_pipeline.seen_ledger`.

| 레코드 | 장부 |
|---|---|
| `new` + `extraction` 이 `ok` · `gone` · `not_article` | `articles` 에 적음 — 다음 수집에서 이미 본 글 |
| `new` + `blocked` · `short` · `failed` | `retry` 에 적음 — 다음 수집에서 기준일과 상관없이 다시 시도 |
| `needs_review` (날짜 모름) | 적지 않음 — 날짜가 없어 기준일에 안 걸리니 다음에도 다시 나온다 (업스테이지처럼 sitemap 에 날짜가 없는 곳은 매번 나온다 · 알려진 한계) |

- 처음 쓰는 장부에는 기준선 1,044건도 심는다. ⑦ 이 영역 파일에서 근거를 빼도 그 글이 새 글로 되살아나지 않게.
- `run_incremental.py` 는 장부를 읽기만 한다. 장부는 갱신 루프가 끝까지 돈 뒤에만 쓴다 — 개발용 실행(`--run-id dev-*`)은 장부를 건드리지 않는다.
- `--no-content` 실행은 결론 난 글이 없어 합치지 않는다.
- 확인(2026-10-11): `final-1010` 을 합친 뒤 kt cloud 를 `--since 2026-09-12` 로 다시 수집하면 새 글 0 · 이미 본 글 13. 장부 없이 돌리면 새 글 13.
