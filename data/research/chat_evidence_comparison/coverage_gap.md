# 채팅만 고른 글은 왜 우리 근거에 없나 (#248)

채팅 1 · 2차 실행 근거의 합집합 중, 우리 같은 조합 게시본 근거에 없는 글을 단계별로 가른다.

- `other_role` — 우리 영역 근거에는 있다 (다른 직무 · 조합으로 감)
- `not_in_area` — 요약(engineering_focus)까지 왔다가 영역 단계에서 빠짐
- `discoverable` — 지금 우리 수집 방식으로 찾히지만 요약 대상에 없음 (당시 누락 · 분류 탈락 · 9/13 이후 게시)
- `unreachable` — 지금 우리 수집 방식으로도 안 찾힘 (주소 · 제목 둘 다로 맞춰 봄)
- `collect_failed` — 지금 이 회사 목록을 아예 못 받음 (403 등) — 판단 불가

같은 글을 다른 주소로 적는 블로그가 있어(채널톡), 우리 근거와는 본문으로도 맞춰 겹침을 센다.

| 조합 | 채팅 근거 | 우리와 겹침 | other_role | not_in_area | discoverable | unreachable | collect_failed |
|---|---:|---:|---:|---:|---:|---:|---:|
| `kakao/backend` | 10 | 6 | 2 | 2 | 0 | 0 | 0 |
| `baemin/frontend` | 10 | 6 | 0 | 0 | 0 | 0 | 4 |
| `daangn/mobile` | 4 | 1 | 1 | 0 | 0 | 2 | 0 |
| `channel/data-ai` | 8 | 7 | 1 | 0 | 0 | 0 | 0 |
| `myrealtrip/frontend` | 7 | 4 | 1 | 2 | 0 | 0 | 0 |
| `lg-ai-research/data-ai` | 8 | 2 | 0 | 3 | 3 | 0 | 0 |
| `buzzvil/backend` | 7 | 6 | 0 | 1 | 0 | 0 | 0 |
| `gs-retail/data-ai` | 8 | 6 | 1 | 1 | 0 | 0 | 0 |
| `inflab/frontend` | 4 | 3 | 1 | 0 | 0 | 0 | 0 |
| `nds/backend` | 9 | 8 | 1 | 0 | 0 | 0 | 0 |
| **합계** | 75 | 49 | 8 | 9 | 3 | 2 | 4 |

## 글별

| 조합 | 사유 | 게시일 | 9/13 이후 | 채팅 판정 | 제목 |
|---|---|---|---|---|---|
| `kakao/backend` | not_in_area | 2025-12-17 |  | confirmed | [MongoDB 8.0 업그레이드 해야하는 12가지 이유](https://tech.kakao.com/posts/803) |
| `kakao/backend` | other_role | 2026-05-06 |  | confirmed | [음성 AI 모델을 프로덕션에 올리기까지: Kanana-O 서빙 최적화 여정](https://tech.kakao.com/posts/821) |
| `kakao/backend` | not_in_area | 2026-08-31 |  | confirmed | [같은 장애를 두 번 겪지 않기 위해, 배포 전에 리뷰합니다 — KRIS 개발기](https://tech.kakao.com/posts/831) |
| `kakao/backend` | other_role | 2026-09-08 |  | failed | [if(kakao)26 둘째 날, 기술 세션 소개](https://tech.kakao.com/posts/835) |
| `baemin/frontend` | collect_failed | 2025-10-23 |  | confirmed | [우아한 디버깅 툴 2부: 좀 더 편하게 일하기 위한 개선들](https://techblog.woowahan.com/23457/) |
| `baemin/frontend` | collect_failed | 2026-09-15 | 예 | confirmed | [집 나간 네트워크는 돌아왔는데 React.lazy는 왜 안 돌아올까](https://techblog.woowahan.com/27330/) |
| `baemin/frontend` | collect_failed | 2025-12-05 |  | confirmed | [잃어버린 접근성을 찾아서](https://techblog.woowahan.com/24605/) |
| `baemin/frontend` | collect_failed | 2026-09-18 | 예 | confirmed | [배달의민족 전자계약서 화면 개편기: AI에게 맡긴 것과 사람이 챙긴 것](https://techblog.woowahan.com/27604/) |
| `daangn/mobile` | unreachable | 모름 |  | unknown | [웹뷰 엔지니어를 위한 iOS Webview Input 경험 개선기](https://medium.com/daangn/%EC%9B%B9%EB%B7%B0-%EC%97%94%EC%A7%80%EB%8B%88%EC%96%B4%EB%A5%BC-%EC%9C%84%ED%95%9C-ios-webview-input-%EA%B2%BD%ED%97%98-%EA%B0%9C%EC%84%A0%EA%B8%B0-94a5c2882118) |
| `daangn/mobile` | unreachable | 모름 |  | unknown | [당근의 사용자 행동 로그 관리 플랫폼: 이벤트센터 개발기](https://medium.com/daangn/%EB%8B%B9%EA%B7%BC%EC%9D%98-%EC%82%AC%EC%9A%A9%EC%9E%90-%ED%96%89%EB%8F%99-%EB%A1%9C%EA%B7%B8-%EA%B4%80%EB%A6%AC-%ED%94%8C%EB%9E%AB%ED%8F%BC-%EC%9D%B4%EB%B2%A4%ED%8A%B8%EC%84%BC%ED%84%B0-%EA%B0%9C%EB%B0%9C%EA%B8%B0-e3c240945882) |
| `daangn/mobile` | other_role | 모름 |  | unknown | [당근의 인증은 어떻게 달라져 왔을까요?](https://medium.com/daangn/%EB%8B%B9%EA%B7%BC%EC%9D%98-%EC%9D%B8%EC%A6%9D%EC%9D%80-%EC%96%B4%EB%96%BB%EA%B2%8C-%EB%8B%AC%EB%9D%BC%EC%A0%B8-%EC%99%94%EC%9D%84%EA%B9%8C%EC%9A%94-a50dd4b7b44c) |
| `channel/data-ai` | other_role | 2026-02-08 |  | confirmed | [이 서비스만 고치면 되겠지? AI가 놓치는 숨은 의존성을 추적하는 법](https://tech.channel.io/kr/articles/tech-graph-db-knowledge-9fef77a3) |
| `myrealtrip/frontend` | not_in_area | 2026-02-11 |  | confirmed | [Product Engineer: iOS 개발자, 프론트엔드에 도전하다](https://blog.myrealtrip.com/pepe-ios-to-frontend-with-ai/) |
| `myrealtrip/frontend` | not_in_area | 2026-03-30 |  | confirmed | [Product Engineer: 전직 백엔드 개발자, AI와 함께한 프론트엔드 도전기](https://blog.myrealtrip.com/pepe-backend-to-frontend-with-ai/) |
| `myrealtrip/frontend` | other_role | 2026-06-30 |  | confirmed | [돌려쓰던 테스트 환경을, 각자의 환경으로: 배포 병목을 없앤 이야기](https://blog.myrealtrip.com/dolryeosseudeon-teseuteu-hwangyeongeul-gagjayi-hwangyeongeuro-baepo-byeongmogeul-eobsaen-iyagi/) |
| `lg-ai-research/data-ai` | discoverable | 2026-03-18 |  | unknown | [[AAAI 2026] AEGIS: An industry anomaly detection system evolving alongside field experts](https://www.lgresearch.ai/blog/view?seq=633) |
| `lg-ai-research/data-ai` | not_in_area | 2026-06-10 |  | confirmed | [피지컬 AI 시대를 여는 Robot Foundation Model(RFM)](https://www.lgresearch.ai/blog/view?seq=652) |
| `lg-ai-research/data-ai` | discoverable | 2026-08-05 |  | unknown | [[CVPR 2026] Beyond Video World Models - 미래의 무엇을 예측해야 하는가](https://www.lgresearch.ai/blog/view?seq=672) |
| `lg-ai-research/data-ai` | not_in_area | 2025-11-24 |  | confirmed | [[2025 AI 윤리 세미나 EP.2] 편향을 넘어, 공정한 AI로의 여정](https://www.lgresearch.ai/blog/view?seq=596) |
| `lg-ai-research/data-ai` | not_in_area | 2025-11-06 |  | confirmed | [[2025 AI 윤리 세미나 EP.1] AI는 인간의 비판적 사고를 어떻게 변화시키는가](https://www.lgresearch.ai/blog/view?seq=593) |
| `lg-ai-research/data-ai` | discoverable | 2026-03-24 |  | unknown | [[AAAI 2026] A Design Guide for Organizations Implementing Agentic AI](https://www.lgresearch.ai/blog/view?seq=637) |
| `buzzvil/backend` | not_in_area | 2026-07-06 |  | confirmed | [AI와 함께 업무 시스템을 다시 설계하다: Salesforce 대체 CRM 개발기](https://tech.buzzvil.com/blog/ai-buzzforce-salesforce-crm) |
| `gs-retail/data-ai` | other_role | 2026-07-02 |  | confirmed | [[사내 지식 AI 만들기 ②·권한] 지식을 한곳에 모았더니, 아무나 다 볼 수 있게 됐다 — payload 필터로 RBAC를 다시 세운 이유](https://gsretail.tistory.com/90) |
| `gs-retail/data-ai` | not_in_area | 2026-08-20 |  | confirmed | [[ AI-DLC 사례 2: 추천 ] AI로 코딩은 빨라졌는데, 왜 실험은 여전히 어려웠을까?](https://gsretail.tistory.com/98) |
| `inflab/frontend` | other_role | 2025-10-29 |  | confirmed | [Amazon S3 보관 비용과 이미지 CDN 트래픽 최적화](https://tech.inflab.com/20251029-optimize-s3/) |
| `nds/backend` | other_role | 2026-07-24 |  | confirmed | [AWS Kiro를 활용한 바이브코딩 협업 및 관리 환경 구축](https://tech.cloud.nongshim.co.kr/blog/aws/4320/) |
