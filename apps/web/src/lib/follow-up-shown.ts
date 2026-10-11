/**
 * 이 탭에서 후속 질문을 이미 보여 준 결과 주소(#256).
 *
 * 질문은 경험 입력의 "다음" 과 `/me` 두 곳에서 뜰 수 있습니다. 입력 화면에서
 * 질문을 보고 건너뛴 사람에게 `/me` 가 같은 질문을 또 내밀면 안 되므로,
 * 보여 준 곳을 결과 주소(`/companies/{회사}/{직무}/me`)로 적어 둡니다.
 *
 * `sessionStorage` 라 탭을 닫으면 잊습니다. 다음 방문에 다시 묻는 것은
 * 괜찮습니다 — 그사이 경험이 바뀌었을 수 있습니다. 저장소를 못 쓰면 보여 준
 * 적 없는 것으로 봅니다. 한 번 더 묻는 쪽이 조용히 안 묻는 쪽보다 낫습니다.
 */

const KEY = "refactor.me.follow-up-shown.v1";

function read(): string[] {
  try {
    const raw = sessionStorage.getItem(KEY);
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
