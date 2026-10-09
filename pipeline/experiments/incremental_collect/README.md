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
의존성은 `tech_blog_company_role_census/requirements.txt` 와 같다.
