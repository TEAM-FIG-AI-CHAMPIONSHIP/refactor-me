/**
 * 이 탭에서 후속 질문을 이미 보여 준 결과 주소(#256).
 *
 * 질문은 `/me` 에 들어올 때 뜹니다. 한 번 보고 넘긴 사람에게 새로고침이나
 * "전체 제안 보기" 뒤 돌아오기만으로 같은 질문을 또 내밀지 않으려고, 보여 준
 * 결과 주소(`/companies/{회사}/{직무}/me`)를 적어 둡니다. 역매칭에서 다른
 * 회사를 누르면 그 회사의 카드로 다시 셉니다 — 주소가 다릅니다.
 *
 * `sessionStorage` 라 탭을 닫으면 잊습니다. 다음 방문에 다시 묻는 것은
 * 괜찮습니다 — 그사이 경험이 바뀌었을 수 있습니다. 저장소를 못 쓰면 보여 준
 * 적 없는 것으로 봅니다. 한 번 더 묻는 쪽이 조용히 안 묻는 쪽보다 낫습니다.
 */

const KEY = "refactor.me.follow-up-shown.v1";
const REPOSITORY_KEY = "refactor.me.repository-asked.v1";

function read(key = KEY): string[] {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function wasFollowUpShown(resultPath: string): boolean {
  return read().includes(resultPath);
}

export function markFollowUpShown(resultPath: string): void {
  const shown = read();
  if (shown.includes(resultPath)) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...shown, resultPath]));
  } catch {
    /* 저장 실패는 넘깁니다. 다음에 한 번 더 물을 뿐입니다. */
  }
}

/**
 * 저장소 확인 칸(`CandidateConfirm`)에 올렸던 항목. `/me` 가 다시 묻지 않게
 * 경험 입력을 제출할 때 적어 둡니다.
 *
 * 세션의 후보는 `finishMatchFlow()` 가 제출하면서 지웁니다. 그래서 `/me` 에서
 * `useMatchCandidates()` 를 읽어도 이미 비어 있습니다. 확인 칸에서 사용자가
 * 켜지 않은 항목은 "아니라고 답한" 것이라, 결과 화면이 같은 것을 또 물으면 이
 * 이슈가 피하려던 중복 질문이 됩니다. 제출마다 덮어씁니다 — 마지막으로 본
 * 확인 칸이 기준입니다.
 */
export function rememberRepositoryAsked(ids: string[]): void {
  try {
    sessionStorage.setItem(REPOSITORY_KEY, JSON.stringify(ids));
  } catch {
    /* 저장 실패는 넘깁니다. `/me` 가 한 번 더 물을 뿐입니다. */
  }
}

export function repositoryAskedIds(): string[] {
  return read(REPOSITORY_KEY);
}
