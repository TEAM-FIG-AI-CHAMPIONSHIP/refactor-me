# 기술 글 다시 판정 결과 (③')

첫 갱신에서 Haiku 4.5가 "기술 글"로 골라 영역에 붙인 글과 "기술 글 아님"으로 거른 글 405편을 Sonnet 5.5로 다시 갈랐습니다. 그 결과 붙어 있던 글 42편을 근거에서 뺐고, 걸러졌던 글 12편을 다시 붙이려 했습니다(7편 붙음, 5편은 맞는 영역이 없어 대기 목록). 바뀐 회사는 15곳이고, 화면 조합 수(74)는 그대로입니다.

12/27 #413 리뷰(다은 · 유성)를 받아 직접 지정했던 넥스트리 (3)편을 근거에서 다시 뺐고, 그 글 하나만 인용하던 Jackson 카드를 지웠습니다. 그래서 다시 붙인 글은 6편입니다. ④ 가 다른 직무 글을 붙여 기준을 넘은 웹 프론트엔드 3조합도 내렸습니다(아래 "확인해 볼 것").

## 왜 다시 판정했나

- ③ 요약 단계는 비용 때문에 Haiku를 썼습니다(#274 10/10~10/11 댓글). 그런데 첫 갱신 결과에서 행사 후기, 제품 홍보, 뉴스레터가 기술 글로 붙은 경우가 보였습니다.
- 같은 ③ 프롬프트를 Sonnet에 주고 kt cloud로 시험해 보니, Haiku가 거른 17편 중 6편을 다시 기술 글로 들였고 6편 모두 홍보 글이었습니다. 프롬프트 기준(규칙 11)이 약하다고 보고, 판정만 하는 프롬프트를 따로 만들었습니다(`classify_engineering.py`).
- 새 프롬프트는 "기술 문제를 어떻게 설계·구현·운영·검증·분석했는지 설명하는 글"만 기술 글로 보고, 본문 기준으로 판단하게 했습니다. 경계에 있는 글은 본문을 직접 읽고 확인했습니다.

## 결과

- 근거에서 뺀 글: 42편. 제품 소개 16, 행사 후기 8, 시장 동향 8, 뉴스레터 3, 경영·전략 칼럼 2, 그 밖 5
- 다시 붙이려 한 글: 12편. 7편이 영역에 붙었고, 메가존 5편은 맞는 영역이 없어 대기 목록으로 갔습니다
- 카드: 근거가 모두 빠진 새 카드 18장이 사라지고, 새 카드 13장이 생겼습니다. 기존(9월) 카드는 바뀌지 않았습니다
- 근거가 2편 밑으로 준 조합은 없어서 더 내린 조합은 없습니다

## 직접 지정한 2편

- 넥스트리 "모던 백엔드 - Spring Boot 4.0 개관(3)": Sonnet은 강좌 목차 안내라 기술 글이 아니라고 했지만, 같은 강좌 (4)편은 기술 글로 판정됐고 9월 게시본 백엔드도 같은 "모던 백엔드" 연재 글 10편을 근거로 쓰고 있어 기술 글로 지정했습니다
  - 12/27: 리뷰에서 두 사람 모두 빼자고 해서 지정을 거두고(`overrides.json` 에서 지움) 서버·백엔드 · 데이터·AI 근거에서 뺐습니다. 이 글만 인용하던 카드 `sg-6996c58870381ead` 도 지웠습니다. ⑤ 를 다시 돌리면 뺀 자리에 새 카드를 쓰므로 카드만 지웠습니다
- 네이버 harness MCP 세션 소개 페이지: Sonnet은 기술 글이라고 했지만 본문이 695자짜리 개요뿐이라 기술 글 아님으로 지정했습니다(원래 Haiku 판정과 같아 바뀐 것은 없습니다)

## 확인해 볼 것

- 넥스트리 백엔드 새 카드 "컴파일은 통과하는데 날짜 응답 형식이 바뀌는 Jackson 3 전환 결함을 계약 테스트로 잡아내기"는 위 (3)편 하나만 근거로 듭니다. (3)편은 강좌 목차이고, 카드의 세부(날짜 기본 포맷, 트레일링 토큰 검사)는 목차에 나온 주제입니다
  - 12/27: 리뷰대로 카드를 지웠습니다
- 넥스트리 (4)편은 ④가 웹 프론트엔드·모바일 영역("폼·상태관리와 디자인 시스템 아키텍처" / "크로스플랫폼 앱과 모바일 UI 대응")에 붙였습니다. 9월에는 같은 연재 글이 모두 백엔드 영역에 있었습니다. 이 글을 인용한 카드는 없어 카드에는 영향이 없고, 근거 목록에만 보입니다
  - 12/27: 리뷰에서 같은 경우가 더 나왔습니다. 넥스트리 웹 프론트엔드 · 모바일에는 "Spring Boot와 JPA로 시작하는 데이터베이스 멀티테넌시"도 새로 붙었습니다(다은). ④ 는 새 글에 영역의 직무를 그대로 물려주기 때문에, 컬리 · CJ올리브영 · SK플래닛 웹 프론트엔드는 서버 · 데이터 글이 붙어 근거 2편을 넘었습니다(유성). 이 세 조합은 그 글을 빼면 2편 밑이라 내렸습니다(`data/research/refresh_loop/first-1227-dropped.json`). 글마다 직무를 따로 판정하는 일은 후속으로 남깁니다
- 다시 판정에 쓴 Sonnet 판정 전체: `data/research/refresh_loop/first-1224-rejudge/judgments.json`

## 근거에서 뺀 글 42편

### 제품 소개 16편

- 안랩클라우드메이트 · [대용량 사진·영상, 아직도 메신저로 보내고 계신가요?](https://techblog.ahnlabcloudmate.com/blog-drive-secure-file-sharing/)
  - 네이버웍스 드라이브의 기능과 요금을 유치원 사례로 안내하는 제품 홍보 글이라 구현 방법이 없다.
- 안랩클라우드메이트 · [의료 AX 가속을 위한 안전판](https://techblog.ahnlabcloudmate.com/yiryo-ax-gasogeul-wihan-anjeonpan/)
  - 의료 AI 규제 동향을 짚으면서 SecureBridge 솔루션을 홍보하는 글이며 구체적인 구현 방법이 없다.
- 컴투스 · [이벤트 원본 데이터를 클라우드 스토리지로 내보내기](https://on.com2us.com/tech/event-data-export-cloud-storage/)
  - Hive 애널리틱스의 데이터 내보내기 기능을 콘솔 사용 순서 위주로 소개하는 제품 기능 안내이며, 내부 설계나 구현 방법은 다루지 않습니다.
- 컴투스 · [자연어로 세그먼트의 구매 리텐션 확인하기: Hive Axyl Plugin 활용 4편](https://on.com2us.com/tech/hive-axyl-plugin-segment-retention/)
  - Hive Axyl Plugin으로 자연어 세그먼트와 리텐션을 생성하는 사용법을 홍보 중심으로 소개하는 글이며, 플러그인의 구현 방법은 설명하지 않습니다.
- 컴투스 · [자연어로 대시보드 핵심 변화 요약하기: Hive Axyl Plugin 활용 3편](https://on.com2us.com/tech/hive-axyl-plugin-dashboard-summary/)
  - Hive Axyl Plugin의 대시보드 자연어 요약 기능을 사용 예시로 소개하는 제품 홍보성 글이며, 내부 구현이나 기술적 해결 과정이 없습니다.
- 컴투스 · [자연어로 차트와 대시보드 구성하기: Hive Axyl Plugin 활용 2편](https://on.com2us.com/tech/hive-axyl-plugin-chart-dashboard/)
  - Hive Axyl Plugin으로 자연어 차트와 대시보드를 만드는 사용 안내 및 기능 소개가 중심이고, 설계·구현 원리가 아닌 제품 사용 흐름과 홍보로 마무리된다.
- 가비아 · [침해사고 사전점검이란? 지금 내부에 침투한 공격자가 있는지 알아보기](https://library.gabia.com/contents/infrahosting/16252/)
  - 가비아 침해사고 사전점검 서비스를 소개하는 글이며 점검 항목을 개괄할 뿐 구체적인 기술 구현이나 분석 방법은 거의 없다.
- 가비아 · [EDR 보안관제란? 엔드포인트에서 시작하는 실시간 위협 탐지·대응](https://library.gabia.com/contents/infrahosting/16232/)
  - EDR 보안관제 서비스의 필요성과 기능을 소개하고 도입을 권하는 홍보성 글이며 구체적인 구현이나 설계 방법은 없다.
- 메가존클라우드 · [Microsoft — Azure Container Apps Sandboxes 정식 출시(GA): AI 에이전트와 격리된 임시 컴퓨팅 아키텍처의 전환점](https://blog.megazone.io/2026/09/28/microsoft-azure-container-apps-sandboxes-%ec%a0%95%ec%8b%9d-%ec%b6%9c%ec%8b%9cga-ai-%ec%97%90%ec%9d%b4%ec%a0%84%ed%8a%b8%ec%99%80-%ea%b2%a9%eb%a6%ac%eb%90%9c-%ec%9e%84%ec%8b%9c-%ec%bb%b4/)
  - Azure Container Apps Sandboxes 정식 출시를 요약한 제품 소개 글로, 스펙 나열과 도입 제언이 중심이고 구체적인 설계나 구현 방법은 거의 없다.
- 메가존클라우드 · [Microsoft Source Signal — Microsoft-Decision-1: 초고속 의사결정 및 구조화된 분류를 위한 엔터프라이즈 AI 모델 공개](https://blog.megazone.io/2026/10/12/microsoft-source-signal-microsoft-decision-1-%ec%b4%88%ea%b3%a0%ec%86%8d-%ec%9d%98%ec%82%ac%ea%b2%b0%ec%a0%95-%eb%b0%8f-%ea%b5%ac%ec%a1%b0%ed%99%94%eb%90%9c-%eb%b6%84%eb%a5%98%eb%a5%bc/)
  - 신규 모델 Microsoft-Decision-1의 공개 소식과 성능·비용 수치를 요약한 제품 소개이며, 설계·구현 방법에 대한 설명은 거의 없다.
- 메가존클라우드 · [Microsoft — 코딩 AI의 비용 구조를 뒤흔드는 MAI-Code-1.1-Flash 경량화 모델 출시](https://blog.megazone.io/2026/10/14/microsoft-%ec%bd%94%eb%94%a9-ai%ec%9d%98-%eb%b9%84%ec%9a%a9-%ea%b5%ac%ec%a1%b0%eb%a5%bc-%eb%92%a4%ed%9d%94%eb%93%9c%eb%8a%94-mai-code-1-1-flash-%ea%b2%bd%eb%9f%89%ed%99%94-%eb%aa%a8%eb%8d%b8/)
  - MAI-Code-1.1-Flash 모델 출시 소식으로 가격·벤치마크 비교와 도입 체크리스트 중심이며, 구현·설계 방법은 거의 다루지 않는 제품 소개다.
- 메가존클라우드 · [엔터프라이즈 멀티 에이전트 거버넌스와 플랫폼 아키텍처 분석: Copilot, Microsoft IQ, Agent 365 체계](https://blog.megazone.io/2026/10/28/%ec%97%94%ed%84%b0%ed%94%84%eb%9d%bc%ec%9d%b4%ec%a6%88-%eb%a9%80%ed%8b%b0-%ec%97%90%ec%9d%b4%ec%a0%84%ed%8a%b8-%ea%b1%b0%eb%b2%84%eb%84%8c%ec%8a%a4%ec%99%80-%ed%94%8c%eb%9e%ab%ed%8f%bc-%ec%95%84/)
  - 마이크로소프트의 Copilot, Microsoft IQ, Agent 365 플랫폼 체계를 고객 사례 위주로 소개하고 의견을 덧붙인 글이며, 구체적인 구현이나 검증 방법은 거의 없다.
- 메가존클라우드 · [Microsoft Azure AI Foundry — fal AI 파트너십을 통한 멀티모달·비디오 생성 혁신](https://blog.megazone.io/2026/11/09/microsoft-azure-ai-foundry-fal-ai-%ed%8c%8c%ed%8a%b8%eb%84%88%ec%8b%ad%ec%9d%84-%ed%86%b5%ed%95%9c-%eb%a9%80%ed%8b%b0%eb%aa%a8%eb%8b%ac%c2%b7%eb%b9%84%eb%94%94%ec%98%a4-%ec%83%9d%ec%84%b1/)
  - fal 파트너십과 모델 통합 소식을 요약한 홍보성 글로, 구현이나 검증 방법은 일반적인 체크리스트 수준에 그친다.
- 삼성반도체 · [맞춤형 Foundry 로직-메모리 통합으로 고성능 컴퓨팅의 미래를 앞당기다](https://semiconductor.samsung.com/kr/news-events/tech-blog/advancing-high-performance-compute-with-customized-foundry-logic-memory-integration/)
  - 삼성 Foundry의 cHBM 로직-메모리 통합 솔루션을 개괄적으로 소개하고 홍보하는 글이며 구체적인 설계·구현 방법은 거의 없습니다.
- 삼성반도체 · [삼성전자 BM1773: AI 데이터센터를 위한 초고밀도 스토리지 솔루션](https://semiconductor.samsung.com/kr/news-events/tech-blog/samsung-bm1773-ultra-high-density-storage-solution-for-ai-data-centers/)
  - BM1773 SSD의 용량, 내구성, Die Failure Recovery 등 사양을 홍보하는 제품 소개이며 설계·구현 방법에 대한 설명은 얕다.
- 삼성반도체 · [차세대 저전력 메모리, 삼성 LPDDR6 — Qualcomm Technologies 신규 Snapdragon® 플랫폼에서 업계 최초 검증 완료](https://semiconductor.samsung.com/kr/news-events/tech-blog/samsung-lpddr6-advancing-low-power-memory-for-ai-with-industry-first-validation-on-qualcomm-technologies-new-snapdragon-platform/)
  - LPDDR6의 사양과 Qualcomm 플랫폼 검증 성공을 알리는 제품·성과 홍보가 중심이고, 임원 코멘트가 들어 있으며 구현이나 검증 방법은 거의 다루지 않는다.

### 시장 동향 8편

- 어피닛 · [[뉴스레터] Cover Story - 6호](https://blog.afinit.com/뉴스레터-cover-story-6호-334301)
  - 인도 금융 포용과 대출 시장 동향을 정리한 뉴스레터형 글로, 기술 구현 방법은 거의 없다.
- 가비아 · [[데이터센터 입문 시리즈] 6가지 조건이 정하는 입지 선택](https://library.gabia.com/contents/infrahosting/16132/)
  - 데이터센터 입지를 정하는 여섯 조건과 업계 동향을 개괄하는 입문 해설로, 설계·구현·운영·검증의 구체적 기술 방법이 중심이 아니라 산업 설명에 가깝습니다.
- 한컴 · [오버나이트 에이전트 플릿(Overnight Agent Fleet) 구축 체크리스트](https://tech.hancom.com/overnight-agent-fleet/)
  - 오버나이트 에이전트 플릿의 개념, 도입 통계, 시장 규모, 로드맵과 한국 기업 대응 전략을 다루는 트렌드·전략 성격의 글이며 구체적인 설계나 구현 방법은 거의 없습니다.
- 카카오엔터프라이즈 / 카카오클라우드 · [<인사이트> 데이터센터 공급난, 앞으로도 계속? — 글로벌 부동산 투자사들이 본 한국 데이터센터 시장 현황과 중장기 전망](https://blog.kakaocloud.com/294)
  - 부동산 투자사 보고서를 인용해 데이터센터 공급난을 분석하고 하이브리드 GPUaaS 상품으로 연결하는 시장 동향 및 제품 홍보 글이다.
- kt cloud · [[트렌드 리포트] AI 인프라 경쟁부터 클라우드 장애까지, 2026 하반기 IT 이슈 총정리](https://tech.ktcloud.com/entry/2026-12-ktcloud-ittrendreport)
  - 2026 하반기 IT 이슈를 훑는 트렌드 리포트로, 산업 동향과 일반적 제언 위주이고 구체적인 구현 방법은 없다.
- kt cloud · [[인사이트] AI가 작업복을 입었다: 1.4조 원 피지컬AI 프로젝트와 클라우드 인프라](https://tech.ktcloud.com/entry/2026-11-ktcloud-physical-ai-manufacturing-cloud-infrastructure)
  - 정부 피지컬AI 사업 내용과 국내외 동향을 정리하고 클라우드 사업자의 역할을 논하는 산업 동향 글이며, 구체적인 구현 방법은 없다.
- kt cloud · [[기술 트렌드] 2026 아태지역 데이터센터 지형도: AI 수요 폭발과 전력망의 한계](https://tech.ktcloud.com/entry/2026-11-ktcloud-apac-ai-data-centers-power-grid)
  - 아태지역 데이터센터의 수요, 투자, 입지 변화를 다룬 시장 동향 리포트로 구체적인 기술 구현 방법은 없다.
- kt cloud · [[인사이트] 로봇은 왜 챗봇과 GPU 수요가 다를까? 피지컬 AI 시대의 인프라 전략](https://tech.ktcloud.com/entry/2026-10-ktcloud-physical-ai-rfm-gpu-infrastructure)
  - 젠슨 황 방한과 GPU 수요 전망을 다룬 산업 동향·개인 견해 중심 글이며, 세 대의 컴퓨터 구조 설명이 있어도 구현이나 검증 방법은 거의 없다.

### 행사 후기 8편

- 안랩클라우드메이트 · [ISF 2026 Wrap up: AI, 이제는 실전이다!](https://techblog.ahnlabcloudmate.com/isf-2026-wrap-up-ai-ijeneun-siljeonida/)
  - ISF 2026 행사의 부스 분위기와 세션 내용을 정리한 랩업 후기이며 제품 홍보 성격이 강하고 기술 구현 설명이 없다.
- 가비아 · [VDI로 시작하는 병원 정보 보안 | KHISC 2026 후기](https://library.gabia.com/contents/infrahosting/16158/)
  - KHISC 2026 컨퍼런스 부스 참가 후기이자 가비아 VDI 상품 소개이며 구현 방법보다 제품과 규제 안내가 중심이다.
- 가비아 · [쿠버네티스 Cilium부터 AIOps까지 | Cloud Club 9기 클라우드 스터디 후기](https://library.gabia.com/contents/infrahosting/15975/)
  - Cloud Club 스터디 3건의 후기와 가비아 클라우드 크레딧 후원을 알리는 글이며, 기술 구현 상세보다 스터디원 소감과 서비스 홍보가 중심입니다.
- 카카오엔터프라이즈 / 카카오클라우드 · [<현장 스케치> ️ 공공기관 민간 클라우드 전환을 위한 '민간 클라우드 서비스 설명회'](https://blog.kakaocloud.com/293)
  - 공공기관 대상 클라우드 서비스 설명회의 현장 스케치로, 카카오클라우드의 인증과 서비스를 소개하는 행사 후기이자 홍보 글이다.
- kt cloud · [[현장 스케치] AI 인프라의 경쟁력, 이제는 '통합'이다! - 2026 OCP Global Summit](https://tech.ktcloud.com/entry/2026-11-ktcloud-ocp-2026-ai-infrastructure-integration)
  - OCP Global Summit 참관 현장 스케치로, 800V DC나 액체냉각 같은 기술을 소개하긴 하지만 행사 후기와 참관 소감이 중심이고 자체 구현 방법은 아니다.
- kt cloud · [[현장 스케치] AI 에이전트 시대, 사이버보안은 어떻게 달라지고 있을까? - GovWare 2026](https://tech.ktcloud.com/entry/2026-11-ktcloud-govware-2026-agentic-ai-cybersecurity)
  - GovWare 2026 참관 후기로 발표 내용을 요약하고 참관단 소감을 전하는 현장 스케치이며 직접 구현한 기술 방법은 없다.
- 농심데이터시스템(NDS) · [re:Invent 2026 키노트 리뷰: 에이전트가 슈퍼 유저가 됐다 – AWS re:Invent 2026 현장 리뷰](https://tech.cloud.nongshim.co.kr/blog/aws/4776/)
  - re:Invent 키노트 현장 리뷰로, 발표된 제품과 고객 사례를 소개하는 행사 후기이며 구체적인 설계·구현 방법은 거의 없다.
- 삼성반도체 · [OCP Global Summit 2026: AI 시대를 향한 혁신의 확장](https://semiconductor.samsung.com/kr/news-events/tech-blog/ocp-global-summit-2026-scaling-innovation-for-the-ai-era/)
  - OCP Global Summit 참가 및 전시·세션 내용을 소개하는 행사 스케치 성격이며 구체적인 설계·구현 방법은 거의 없다.

### 뉴스레터 3편

- 안랩클라우드메이트 · [월간 AI 보안 소식 12월호](https://techblog.ahnlabcloudmate.com/monthly_ai_report_december_security_brief/)
  - 월간 AI 보안 뉴스를 모은 소식지로, 후반의 금융권 망분리와 데이터 등급 기반 AI 활용 논의도 일반적인 개념과 제품 소개 수준이다.
- 안랩클라우드메이트 · [월간 AI 보안 소식 11월호](https://techblog.ahnlabcloudmate.com/monthly_ai_report_november_security_brief/)
  - 월간 AI 보안 뉴스를 모은 뉴스레터로, Notion 사고 사례와 체크리스트를 다루지만 기술 방법을 설계·구현·검증하는 내용이 중심이 아니다.
- 안랩클라우드메이트 · [월간 AI 보안 소식 10월호](https://techblog.ahnlabcloudmate.com/monthly_ai_report_october_security_brief/)
  - 월간 AI 보안 뉴스 모음이며, 금융보안원 평가 기준 17개 항목을 체크리스트로 소개해도 소식과 의견이 중심이라 구현이나 검증 사례가 아니다.

### 경영·전략 칼럼 2편

- 카카오엔터프라이즈 / 카카오클라우드 · [<인사이트> 에이전틱 AI 도입 격차, 어떻게 좁힐까? 맥킨지가 제시하는 일하는 방식의 변화](https://blog.kakaocloud.com/292)
  - 맥킨지 보고서를 바탕으로 AI 도입 투자 비율, 변화 리더십, 경영진 역할을 다루는 경영·조직 전략 글이며 기술 구현 내용이 없다.
- 메가존클라우드 · [Microsoft — The Infinite SaaS Factory: 에이전트 시대의 시스템 재정의와 소프트웨어 패러다임 전환](https://blog.megazone.io/2026/10/12/microsoft-the-infinite-saas-factory-%ec%97%90%ec%9d%b4%ec%a0%84%ed%8a%b8-%ec%8b%9c%eb%8c%80%ec%9d%98-%ec%8b%9c%ec%8a%a4%ed%85%9c-%ec%9e%ac%ec%a0%95%ec%9d%98%ec%99%80-%ec%86%8c%ed%94%84/)
  - 사티아 나델라의 SaaS 비전을 요약한 패러다임 전환 논평으로, 벤치마크나 구체적 구현 방법 없이 전략적 의견과 일반적 체크리스트 위주다.

### 인물 인터뷰 1편

- 어피닛 · [우버 등 글로벌 기업서 나와 어피닛 CAIO가 된 까닭은? 데바르야 두타 인터뷰](https://blog.afinit.com/우버-등-글로벌-기업서-나와-어피닛-caio가-된-까닭은-데바르야-두타-인터뷰-319027)
  - CAIO 합류 동기와 AI·인도 시장 전망, 회사 비전을 묻는 인터뷰로, 구체적인 기술 구현 설명은 거의 없다.

### 교육 프로그램 소개 1편

- 카카오 · [잘 만들었다면, 잘 배운 것일까? : 카카오테크 캠퍼스가 고민한 주니어 개발자의 성장](https://tech.kakao.com/posts/847)
  - 카카오테크 캠퍼스의 교육 커리큘럼과 멘토링 방식, 학생 성장 사례를 다루는 교육·운영 글이며 기술 문제의 설계나 구현을 설명하지 않습니다.

### 조직·문화 소개 1편

- 마이리얼트립 · [첫 커리어를 창업가처럼: 마이리얼트립 신입 두 사람의 20개월](https://blog.myrealtrip.com/ceos-keorieoreul-cangeobgaceoreom-mairieolteurib-sinib-du-saramyi-20gaeweol/)
  - 신입 두 사람의 업무 경험과 일하는 방식을 소개하는 채용 홍보성 인터뷰로 기술 구현은 거의 다루지 않는다.

### 경험 에세이 1편

- 넥스트리 · [AI 다섯을 고용했더니, 내가 제일 바빴다](https://www.nextree.io/ai-daseoseul-goyonghaessdeoni-naega-jeil-babbassda/)
  - AI 에이전트로 드라마 제작팀을 꾸린 경험을 이야기 중심으로 풀어낸 글로, 대본 수정 사례와 소감이 중심이고 재현 가능한 기술 구현 방법은 거의 없다.

### 수상 소식 1편

- 삼성반도체 · [CES 2025 혁신상 수상 인터뷰 1편. LPDDR5X](https://semiconductor.samsung.com/kr/news-events/tech-blog/ces-innovations-awards-2025-honoree-interview-lpddr5x/)
  - CES 혁신상 수상 인터뷰로 제품 소개와 전망이 중심이며, 기술 언급(F-DVFS, 백랩 등)은 있으나 깊은 설계·구현 설명은 없습니다.

## 다시 붙이려 한 글 12편

- 채널코퍼레이션 / 채널톡 · [AI로 만들고, 디자인으로 완성한 3개월](https://tech.channel.io/kr/articles/AI%EB%A1%9C-%EB%A7%8C%EB%93%A4%EA%B3%A0-%EB%94%94%EC%9E%90%EC%9D%B8%EC%9C%BC%EB%A1%9C-%EC%99%84%EC%84%B1%ED%95%9C-3%EA%B0%9C%EC%9B%94-6e4434b8)
  - 붙음: 서버·백엔드, 웹 프론트엔드
  - 데이터 분석 툴 '노트북'을 만들며 클로드 코드로 실행 가능한 프로토타입을 만들어 셀 간 데이터 흐름을 검증하고, 디자인 시스템 밀도 값을 조정하고, AI CoS 진입 경로를 설계한 과정을 구체적으로 설명한 제품 개발 회고입니다.
- 당근마켓 / 당근 · [국내 최초 광고 MCP를 출시하며, 개발자의 역할은 어디까지 넓어졌을까?](https://medium.com/daangn/%EA%B5%AD%EB%82%B4-%EC%B5%9C%EC%B4%88-%EA%B4%91%EA%B3%A0-mcp%EB%A5%BC-%EC%B6%9C%EC%8B%9C%ED%95%98%EB%A9%B0-%EA%B0%9C%EB%B0%9C%EC%9E%90%EC%9D%98-%EC%97%AD%ED%95%A0%EC%9D%80-%EC%96%B4%EB%94%94%EA%B9%8C%EC%A7%80-%EB%84%93%EC%96%B4%EC%A1%8C%EC%9D%84%EA%B9%8C-8dea7fe41c07?source=rss----4505f82a2dbd---4)
  - 붙음: 데이터·AI, 모바일, 서버·백엔드
  - 광고 MCP를 만들며 API 대신 질문 기준으로 도구를 설계하고 OAuth 2.1 인증을 연동하고 호출 한도와 호환성 문제를 푼 과정을 구체적으로 설명한 개발 사례다.
- kt cloud · [[인사이트] GPUaaS 네트워크 경쟁 구조 분석](https://tech.ktcloud.com/entry/2026-10-ktcloud-gpuaas-network-scale-up-scale-out)
  - 붙음: 서버·백엔드
  - GPUaaS에서 NVLink scale-up과 InfiniBand·RoCE·Ethernet scale-out 같은 네트워크 구조가 학습 성능에 어떻게 작용하는지 기술적으로 해설하는 글이다.
- 메가존클라우드 · [[TypeSafe AI] — Jev와 인지 모델: ‘문장 생성’을 포기하고 ‘즉각적 직관 판단’을 택한 System 1 AI의 등장](https://blog.megazone.io/2026/09/22/typesafe-ai-jev%ec%99%80-%ec%9d%b8%ec%a7%80-%eb%aa%a8%eb%8d%b8-%eb%ac%b8%ec%9e%a5-%ec%83%9d%ec%84%b1%ec%9d%84-%ed%8f%ac%ea%b8%b0%ed%95%98%ea%b3%a0-%ec%a6%89%ea%b0%81%ec%a0%81/)
  - 맞는 영역이 없어 대기 목록
  - 텍스트 생성 없이 타입화된 병렬 판단만 하는 System 1 모델의 구조와 한계를 설명하고, 라우팅과 가드레일에 적용하는 설계 방안을 제시하는 기술 해설이다.
- 메가존클라우드 · [Keycloak 설치 및 구성 매뉴얼 (GCP WIF 테스트)](https://blog.megazone.io/2026/10/08/keycloak-%ec%84%a4%ec%b9%98-%eb%b0%8f-%ea%b5%ac%ec%84%b1-%eb%a7%a4%eb%89%b4%ec%96%bc-gcp-wif-%ed%85%8c%ec%8a%a4%ed%8a%b8/)
  - 맞는 영역이 없어 대기 목록
  - ngrok 터널링과 Keycloak 설치, systemd 서비스 등록, Realm과 Client 구성까지 명령어 중심으로 설명한 설치 및 구성 튜토리얼이다.
- 메가존클라우드 · [Cloud Shell](https://blog.megazone.io/2026/10/12/cloud-shell/)
  - 붙음: 서버·백엔드
  - gcloud 명령어 구조와 필터링, SSH, 방화벽, 로깅 등 Cloud Shell 사용법을 예시와 함께 설명한 기술 튜토리얼이다.
- 메가존클라우드 · [Microsoft — 내부자 위협이 된 AI 에이전트의 통제: Project Perception과 가디언 에이전트 아키텍처](https://blog.megazone.io/2026/10/26/microsoft-%eb%82%b4%eb%b6%80%ec%9e%90-%ec%9c%84%ed%98%91%ec%9d%b4-%eb%90%9c-ai-%ec%97%90%ec%9d%b4%ec%a0%84%ed%8a%b8%ec%9d%98-%ed%86%b5%ec%a0%9c-project-perception%ea%b3%bc-%ea%b0%80/)
  - 붙음: 서버·백엔드
  - 에이전트 거버넌스를 위한 다계층 방어 아키텍처(식별, 동적 위험 계산, 가디언 에이전트 사전 검증, 추론 투명성)와 한계, 적용 체크리스트를 기술적으로 해설한다.
- 메가존클라우드 · [Microsoft — 의료 초지능의 서막: MAI-DxO와 순차적 진단 오케스트레이션 아키텍처](https://blog.megazone.io/2026/10/26/microsoft-%ec%9d%98%eb%a3%8c-%ec%b4%88%ec%a7%80%eb%8a%a5%ec%9d%98-%ec%84%9c%eb%a7%89-mai-dxo%ec%99%80-%ec%88%9c%ec%b0%a8%ec%a0%81-%ec%a7%84%eb%8b%a8-%ec%98%a4%ec%bc%80%ec%8a%a4%ed%8a%b8/)
  - 맞는 영역이 없어 대기 목록
  - Science 게재 연구인 SDBench 평가 설계와 MAI-DxO 다중 에이전트 오케스트레이션 구조, 벤치마크 결과와 한계를 분석한 연구 소개 글이다.
- 메가존클라우드 · [가성비 모델 찾기 2 — GPT-6.2 · Gemini 4 Neon 반영](https://blog.megazone.io/2026/11/19/claude-gpt-gemini-price-performance-2026-11-part-2/)
  - 맞는 영역이 없어 대기 목록
  - 새 모델을 반영해 같은 방법론으로 점수 구간별 최저가와 벤치마크별 과제당 비용을 재계산하고 가정과 한계를 밝힌 데이터 기반 분석 글이다.
- 메가존클라우드 · [Microsoft AI — MAI Transcribe 2.5: 1시간 오디오 6초 미만 처리 및 시간당 $0.10로 재정의한 엔터프라이즈 음성 인식 프런티어](https://blog.megazone.io/2026/12/04/microsoft-ai-mai-transcribe-2-5-1%ec%8b%9c%ea%b0%84-%ec%98%a4%eb%94%94%ec%98%a4-6%ec%b4%88-%eb%af%b8%eb%a7%8c-%ec%b2%98%eb%a6%ac-%eb%b0%8f-%ec%8b%9c%ea%b0%84%eb%8b%b9-0-10%eb%a1%9c/)
  - 맞는 영역이 없어 대기 목록
  - MAI Transcribe 2.5의 아키텍처 기능, 벤치마크 수치(WER·속도·화자 분리), PoC 체크리스트를 분석하는 기술 해설로, 제품 소개 성격이 섞였어도 중심은 구체적인 성능 검증과 기술 분석이다.
- 넥스트리 · [모던 백엔드 _ Spring Boot 4.0 개관(4)](https://www.nextree.io/modeon-baegendeu-_-spring-boot-4-0-gaegwan-4/)
  - 붙음: 모바일, 웹 프론트엔드
  - Spring Boot 4.0의 API 버저닝, 선언형 HTTP 클라이언트, 회복 탄력성 기능과 제거·비권장 기술을 다루는 기술 해설 강좌 소개다.
- 넥스트리 · [모던 백엔드 - Spring Boot 4.0 개관(3)](https://www.nextree.io/modeon-baegendeu-spring-boot-4-0-gaegwan-3/) (직접 지정)
  - 붙음: 데이터·AI, 서버·백엔드. 12/27 리뷰로 다시 뺌
  - 강좌 한 편의 학습 목차를 소개하는 안내문으로, Jackson 3나 JSpecify의 구체적인 기술 설명이나 코드는 본문에 없다.
