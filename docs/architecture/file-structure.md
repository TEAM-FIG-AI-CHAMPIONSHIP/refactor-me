# 웹 파일 구조와 라우팅

`apps/web`의 화면 구조와 공개 URL 규칙을 정리합니다. 사용자가 랜딩에서 고르는
두 탐색 경로를 Next.js App Router의 폴더와 일치시키는 것이 목적입니다.

회사의 이름과 슬러그, 제공할 직무는 코드에 직접 적지 않고 `data/`에서 읽습니다.
사용자가 고른 저장소와 경험은 URL이나 서버 저장소에 넣지 않습니다.

## 공개 라우트

| URL | 역할 | URL에 남는 상태 |
|---|---|---|
| `/` | 두 탐색 방법을 고르는 랜딩 | 없음 |
| `/companies` | 관심 회사와 직무 선택 | 없음 |
| `/companies/[company]/[role]` | 회사 기본 결과 | 회사, 직무 |
| `/match` | 경험 기반 탐색의 직무 선택 | 없음 |
| `/match/[role]/repository` | GitHub 저장소 선택 | 직무 |
| `/match/[role]/experience` | 경험 입력 | 직무 |
| `/match/[role]/result` | 경험 기반 회사 역매칭 결과 | 직무 |
| `/match/[role]/result/[company]` | 그 회사를 내 경험 기준으로 다시 본 결과 (역매칭 결과 카드에서 들어옴) | 직무, 회사 |

`/dev/*`는 개발 중 확인용 내부 페이지이며 사용자의 탐색 흐름에는 포함하지
않습니다. `thumbnail`(제출용 썸네일 캡처)을 뺀 나머지는 프로덕션 빌드에서 404를
돌려줍니다.

| URL | 확인하는 것 |
|---|---|
| `/dev/candidate-confirm` | 저장소 분석(`ANTHROPIC_API_KEY`) 없이 GitHub 저장소 화면의 경험 후보 확인 칸과 근거 배지 (저장소 2개) |
| `/dev/repository-evidence` | GitHub 근거 수집기가 고른 파일 (`POST /api/dev/repository-evidence`) |
| `/dev/reverse-result` | 역매칭 결과 카드 (목 데이터) |
| `/dev/thumbnail` | 투표·제출용 1200×630 썸네일 |

핵심 화면을 구분하는 회사와 직무는 경로 세그먼트로 표현합니다. 저장소, 체크한
경험, 단계 번호처럼 개인적이거나 일시적인 값은 쿼리 파라미터로 만들지 않습니다.

## 사용자 흐름

### A. 내 경험으로 회사 찾기

```text
/
└─ /match
   └─ /match/[role]/repository
      └─ /match/[role]/experience
         └─ /match/[role]/result
            └─ /match/[role]/result/[company]
```

1. 직무를 고르면 그 직무가 이후 모든 단계의 경로에 유지됩니다.
2. 저장소는 선택 사항이며 최대 3개까지 입력합니다.
3. 경험을 저장하면 역매칭 결과로 이동합니다.
4. 결과 URL에는 저장소와 경험값이 포함되지 않습니다.
5. 결과의 회사 카드를 누르면 그 회사를 내 경험 기준으로 다시 본 화면
   (`/match/[role]/result/[company]`)으로 갑니다. 역매칭 흐름의 한 화면이라 주소도
   결과 아래에 두고, 머리는 역매칭 단계이며 경험을 고치러 가는 곳도
   `/match/[role]/repository` 입니다. 그리로 갈 때 지금 주소를 돌아갈 곳으로 적어
   두어(`beginMatchFlow`), 경험을 다 넣으면 그 회사 화면으로 돌아옵니다.
6. 이 화면은 전에 `/companies/[company]/[role]/me` 였습니다. 공유 링크와 내보낸
   문서에 남은 예전 주소는 `next.config.ts` 가 새 주소로 넘깁니다.

### B. 관심 회사부터 보기

```text
/
└─ /companies
   └─ /companies/[company]/[role]
```

회사 갈래는 회사 결과에서 끝납니다. 전에는 결과에서 경험을 넣는 회사 갈래 전용
입력 화면(`/companies/[company]/[role]/experience`)과 그 뒤의 `…/me` 가 있었는데,
결과 화면에서 경험 입력으로 가는 길이 #295 에서 빠지면서 입력 화면을 지웠습니다.
예전 주소는 `next.config.ts` 가 `/match/[role]/repository` 로 넘깁니다.

개인화 결과는 기본 결과와 다른 주소(`/match/[role]/result/[company]`)입니다.
경험은 브라우저에만 있어 같은 주소에서 모드를 바꾸면 서버가 구운 화면이
하이드레이션 순간 통째로 바뀝니다.
자세한 배경은 [ADR-002](./adr-002-company-personalization-routes.md)에 있습니다.

## Next.js 폴더 구조

```text
apps/web/src/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── page.tsx                            /
│   ├── companies/
│   │   ├── page.tsx                        /companies
│   │   └── [company]/[role]/page.tsx       회사 기본 결과
│   ├── match/
│   │   ├── page.tsx                        /match
│   │   └── [role]/
│   │       ├── layout.tsx                  유효 직무 정적 경로 생성
│   │       ├── repository/page.tsx         저장소 선택
│   │       ├── experience/page.tsx         경험 입력
│   │       └── result/
│   │           ├── page.tsx                역매칭 결과
│   │           ├── ReverseResult.tsx        브라우저 경험 기반 결과 영역
│   │           └── [company]/page.tsx      경험 기준 개인화 결과 (역매칭 결과 카드에서)
│   └── dev/                                개발 중 확인용 (프로덕션에서 대부분 404)
├── components/
│   ├── company/CompanyList.tsx
│   ├── experience/
│   │   ├── RepositoryForm.tsx
│   │   └── ExperienceForm.tsx
│   ├── result/
│   └── ui/
├── lib/
│   ├── data.ts                             게시·fixture 데이터 읽기
│   ├── routes.ts                           공개 URL 생성 함수
│   ├── experience-store.ts                 완성된 경험 localStorage 상태
│   ├── match-flow-store.ts                 역매칭 입력 중 저장소·분석 sessionStorage 상태
│   └── personalize.ts
└── types/data.ts
```

## URL과 브라우저 상태의 경계

| 값 | 저장 위치 | 수명 | 이유 |
|---|---|---|---|
| 회사 슬러그 | URL path | 공유 링크 수명 | 결과 화면을 식별함 |
| 직무 슬러그 | URL path | 공유 링크 수명 | 모든 분석 결과의 필수 맥락임 |
| 경험 항목·프로젝트 단계 | `localStorage` (키 하나, `refactor.me.experience.v1`) | 사용자가 지울 때까지 | 다른 회사는 물론 **직무가 달라도** 같은 값을 재사용하지만 공유하면 안 됨 |
| 선택한 GitHub 저장소 | 최종 입력은 `localStorage` | 사용자가 지울 때까지 | 개인 입력이며 URL에 노출하지 않음 |
| 역매칭 입력 중 저장소·분석 결과 | `sessionStorage` | 입력 완료 또는 탭 종료까지 | 같은 세션에서 뒤로 갔다 돌아와도 분석을 다시 부르지 않음 |

브라우저 저장소를 사용할 수 없는 환경에서도 흐름은 동작합니다. 역매칭 흐름은 세션
상태를 읽지 못하면 `/match/[role]/result`를 기본 목적지로 사용합니다. 회사 갈래는
이동 주소를 URL에서 만들므로 세션 상태와 상관없이 회사 결과로 돌아갑니다.

## 결정과 이유

| 결정 | 이유 |
|---|---|
| 핵심 흐름에서 쿼리 파라미터를 쓰지 않음 | 단계와 화면 맥락이 URL 경로만으로 읽히고, 새로고침·공유 시 의미가 흐려지지 않습니다 |
| 회사 결과를 `/companies/[company]/[role]`에 둠 | 회사와 직무가 모두 URL에 드러나며 `match`, `ui`, `api` 같은 최상위 경로와 회사 슬러그가 충돌하지 않습니다 |
| 회사 개인화 결과를 기본 결과와 다른 주소(`/match/[role]/result/[company]`)로 나눔 | 경험은 브라우저에만 있어 같은 URL에서 모드를 바꾸면 하이드레이션 순간 화면이 통째로 바뀝니다. 나눠도 공유 링크에는 개인 경험이 포함되지 않습니다 |
| 경험 입력 폼은 공유하고 주소는 갈래마다 둠 | 같은 입력 규칙과 저장 정책을 한 컴포넌트에서 유지하되, 회사 갈래에 없는 GitHub 단계를 가리키지 않습니다 |
| 게시 데이터를 빌드 시점에 읽음 | `generateStaticParams`로 유효한 회사×직무와 직무 단계를 미리 만들 수 있고 결과가 즉시 열립니다 |
| `routes.ts`에서 경로를 생성함 | 링크 문자열이 여러 컴포넌트에서 어긋나는 것을 막습니다 |

상세한 선택 배경과 영향은
[`adr-001-route-structure.md`](./adr-001-route-structure.md)와, 그 일부를 대체한
[`adr-002-company-personalization-routes.md`](./adr-002-company-personalization-routes.md)에
기록합니다.

## 데이터가 바뀌어도 지켜야 할 규칙

1. 웹 코드에 회사 이름이나 회사 슬러그를 직접 적지 않습니다.
2. 회사 결과의 `generateStaticParams`는 게시된 회사×직무 조합을
   `{ company, role }`로 변환합니다.
3. `/match/[role]`의 `generateStaticParams`는 게시된 분석이 있는 직무를 사용합니다.
4. 동적 경로는 `dynamicParams = false`로 제한해 존재하지 않는 조합을 404로 처리합니다.
5. 회사와 직무 슬러그는 한 번 게시하면 바꾸지 않습니다. 변경이 불가피하면 이전
   주소에서 새 주소로 명시적인 영구 리다이렉트를 추가합니다.

슬러그 형식은 소문자와 숫자, 구분은 하이픈입니다
(`^[a-z0-9]+(-[a-z0-9]+)*$`).
