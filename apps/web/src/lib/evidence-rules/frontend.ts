import type { EvidenceRule } from "./types";

/**
 * "웹 프론트엔드 영역에서 해본 것" 묶음의 읽는 규칙 (#372).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 잘못 읽은 예는 #340 B 웹 프론트엔드 첫
 * 점검(meetlink-fe, WooriZip-FE, refactor-me)에서 가져왔습니다.
 *
 * `notEnough` 에는 점검에서 "틀림" 으로 본 것 가운데, 받은 파일만 보고도 이 경험이
 * 아니라고 가를 수 있는 것만 옮겼습니다(#383 과 같은 기준).
 *
 *  - `navigate` · `useParams` · `router.push` 호출(라우팅 · 접근 흐름 설계)은 적지
 *    않았습니다. 세 저장소 모두 라우트 정의나 가드가 다른 파일(`App.tsx`,
 *    `next.config.ts`)에 있어 "애매" 였습니다. 호출만 보이면 `mustShow` 가 안 보이니
 *    "직접 판단해 주세요" 로 내려갑니다.
 *  - context 를 꺼내 쓰는 쪽(공유 상태 설계), 계산 중 상태값 표시(실시간 데이터 화면),
 *    공용 부품을 가져다 쓰는 한 화면 전용 컴포넌트(재사용 컴포넌트 설계),
 *    `package.json` 의존성 줄(서버 통신 계층, 서버 상태 캐시)도 "애매" 이거나 의존성
 *    줄이라 적지 않았습니다.
 *
 * 기준의 예외가 하나 있습니다. 렌더링 성능 최적화의 "useMemo · useCallback ·
 * React.memo 를 쓴 것" 은 받은 파일만으로는 측정을 거쳤는지 가를 수 없습니다. 측정은
 * 보통 브라우저 개발자 도구로 해서 코드에 남지 않습니다. 그래도 빼면 이 훅이 있는
 * 저장소마다 확인 질문이 하나씩 나와서 넣어 둡니다. 측정 코드가 같이 보이면
 * `mustShow` 에 맞아 그대로 고릅니다(#385 리뷰).
 */
export const FRONTEND_RULES: readonly EvidenceRule[] = [
  {
    experienceId: "component-split",
    mustShow:
      "props 로 내용이나 동작을 바꿔 여러 화면에서 가져다 쓰는 컴포넌트 정의(공용 버튼, 입력, 카드, 레이아웃 부품)",
    notEnough: [],
  },
  {
    /* 페이지 안 헬퍼: WooriZip-FE `VideoAnswerDetail.jsx`. */
    experienceId: "api-client-layer",
    mustShow:
      "화면 밖 별도 모듈에서 서버 요청을 감싸 여러 화면이 가져다 쓰는 코드(공통 클라이언트 인스턴스, 인증 헤더 · 오류 변환 인터셉터, 도메인별 API 함수 모음)",
    notEnough: ["화면 컴포넌트 파일 안에 둔 주소 상수나 요청 헬퍼"],
  },
  {
    experienceId: "form-submit",
    mustShow:
      "여러 입력값을 검증하고 필드별 오류, 제출 중 상태, 서버 응답 오류를 함께 다루는 코드(검증 스키마, 폼 라이브러리 설정, 직접 만든 검증 함수)",
    notEnough: [],
  },
  {
    /* 수동 재조회: WooriZip-FE `VideoAnswerDetail.jsx`. */
    experienceId: "server-state-sync",
    mustShow:
      "서버에서 받은 데이터를 캐시 키로 들고 무효화 · 재요청 시점을 정하는 코드(queryKey 와 invalidateQueries, SWR 의 mutate, 직접 만든 캐시 저장소)",
    notEnough: ["캐시 없이 데이터를 바꾼 뒤 목록을 다시 받아 오는 수동 재조회"],
  },
  {
    /* 한 컴포넌트의 useState: WooriZip-FE `VideoAnswerDetail.jsx`. */
    experienceId: "shared-state",
    mustShow:
      "여러 화면이 같이 쓰는 상태를 만드는 쪽의 코드(Context Provider, 전역 store 정의, 세션 저장소와 구독)와 그 상태를 바꾸는 함수",
    notEnough: ["한 컴포넌트 안에서만 쓰는 useState 묶음"],
  },
  {
    experienceId: "navigation-rule",
    mustShow:
      "라우트를 정의하고 이동 규칙을 정한 코드(중첩 라우트와 Outlet, 리다이렉트(React Router 의 <Navigate>, Next.js 의 redirect()), Next.js 의 중첩 layout · middleware.ts, 로그인이나 조건에 따른 가드, 허용 경로 제한)",
    notEnough: [],
  },
  {
    experienceId: "visual-tokens",
    mustShow:
      "색 · 글자 크기 · 간격 같은 디자인 토큰을 한곳에 정의하고 공용 컴포넌트가 그 토큰을 쓰는 코드(테마 객체, CSS 변수 토큰, Tailwind 테마 설정, variant 를 가진 공용 부품)",
    notEnough: [],
  },
  {
    /* useMemo: meetlink-fe `TimeHeatMap.tsx`. 페이지네이션: refactor-me `CompanyList.tsx`. */
    experienceId: "render-performance",
    mustShow:
      "느린 곳을 재고 고친 흔적(성능 측정 코드나 기록, 그 측정을 근거로 한 코드 분할 · 지연 로딩 · 가상 스크롤 · 메모이제이션)",
    notEnough: [
      "useMemo · useCallback · React.memo 를 쓴 것",
      "목록을 몇 개씩 잘라 보여 주는 페이지네이션",
    ],
  },
  {
    experienceId: "live-view",
    mustShow:
      "바뀌는 데이터를 주기적으로나 연결로 받아 화면에 반영하는 코드(refetchInterval · setInterval 폴링, WebSocket, SSE 구독과 정리)",
    notEnough: [],
  },
];
