/**
 * 주소에서 화면 · 회사 · 직무를 뽑습니다 (#339 4번).
 *
 * 회사와 직무는 모두 주소에 들어 있습니다. 그래서 이벤트를 보내는 자리마다
 * 회사 · 직무를 손으로 넘기지 않고, 보내기 직전에 여기서 한 번에 붙입니다
 * (`config.ts` 의 `before_send`). 근거 글 링크처럼 컴포넌트 깊숙이 있는
 * 자리까지 값을 내려 보내지 않아도 되고, 페이지 방문 기록에도 같은 이름이
 * 붙어 갈래별 · 단계별로 바로 나눠 볼 수 있습니다.
 *
 * 주소 규칙은 `routes.ts` 와 같아야 합니다. 화면이 늘면 여기도 늘립니다 —
 * 모르는 주소는 `other` 로 떨어져서 숫자에서 빠지지는 않습니다.
 */
export type Screen =
  | "home"
  | "companies"
  | "company_result"
  | "match_role"
  | "match_repository"
  | "match_experience"
  | "match_result"
  | "match_company"
  | "other";

export type PageContext = {
  screen: Screen;
  company?: string;
  role?: string;
};

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function pageContext(pathname: string): PageContext {
  const parts = pathname.split("/").filter(Boolean).map(decode);
  const [first, second, third, fourth] = parts;

  if (parts.length === 0) return { screen: "home" };

  if (first === "companies") {
    if (parts.length === 1) return { screen: "companies" };
    if (parts.length === 3) {
      return { screen: "company_result", company: second, role: third };
    }
    return { screen: "other" };
  }

  if (first === "match") {
    if (parts.length === 1) return { screen: "match_role" };
    if (parts.length === 3 && third === "repository") {
      return { screen: "match_repository", role: second };
    }
    if (parts.length === 3 && third === "experience") {
      return { screen: "match_experience", role: second };
    }
    if (parts.length === 3 && third === "result") {
      return { screen: "match_result", role: second };
    }
    if (parts.length === 4 && third === "result") {
      return { screen: "match_company", role: second, company: fourth };
    }
  }

  return { screen: "other" };
}
