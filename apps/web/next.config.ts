import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      /* 회사 갈래의 경험 입력은 없어졌습니다. 회사 결과 화면에서 그리로 가는
         길이 #295 에서 빠졌고, 남은 입구는 `…/me` 하나라 역매칭 흐름의
         GitHub 저장소 화면으로 모읍니다. 예전 링크가 404 가 되지 않게
         넘깁니다. `permanent: false` 인 것은 이 주소를 다시 쓸 수도 있어서
         브라우저에 영구로 남기지 않으려는 것입니다.

         회사 쪽 직무 이름(`:role`)을 역매칭 직무로 그대로 씁니다. 역매칭 직무
         목록(`listRoles()`)이 회사 목록(`index.json`)의 직무에서 만들어져서
         지금은 늘 같습니다. `/match/[role]` 은 `dynamicParams = false` 라 둘이
         갈라지면 여기가 404 로 갑니다(#312 리뷰). */
      {
        source: "/companies/:company/:role/experience",
        destination: "/match/:role/repository",
        permanent: false,
      },
      /* 역매칭 결과의 회사 화면은 원래 `/companies/{회사}/{직무}/me` 였습니다.
         들어오는 길이 역매칭 결과의 회사 카드뿐이라 그 결과 아래로 옮겼고,
         예전에 공유한 링크와 내보낸 문서에 예전 주소가 남아 있어 넘깁니다.
         쿼리는 그대로 따라가지만, 예전 링크의 `?picked=` 를 읽는 화면은 이제
         없습니다(ADR-002). 직무 이름에 대한 가정은 위와 같습니다. */
      {
        source: "/companies/:company/:role/me",
        destination: "/match/:role/result/:company",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
