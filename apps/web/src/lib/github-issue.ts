/**
 * 제안 하나를 GitHub 이슈 작성 화면으로 넘깁니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * md 복사는 행동 직전에서 멈춥니다. 붙여 넣을 곳을 사용자가 정해야 하고,
 * 복사하는 순간 우리와 끊깁니다. 대상이 개발자라면 더 가까운 착지점이
 * 있습니다 — 이슈는 그 사람이 실제로 일하는 자리입니다.
 *
 * 인증도 API 도 백엔드도 필요 없습니다. 주소 하나입니다.
 *
 * 그리고 이 버튼은 담기 바구니를 **읽지도 쓰지도 않습니다.** 카드 하나를 읽어
 * 주소를 만들 뿐이라, #185 의 id 중복(제안 id 가 조합 간에 안 유일해서 제목이
 * 덮어써지는 문제)이 구조적으로 닿지 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ── 길이 ──────────────────────────────────────────────────────────────
 * 한글은 퍼센트 인코딩에서 한 자가 9바이트(`%XX%XX%XX`)가 됩니다. 그래서
 * 예산은 **글자수가 아니라 인코딩 후 바이트**로만 이야기합니다. 게시본
 * 79조합 624개 제안으로 완성된 주소를 재면 평균 2,654 B · 최대 4,435 B 로,
 * 실사용 한계(8KB 대) 안에 1.8배 여유가 있습니다.
 *
 * 제안의 `body` 산문은 넣지 않습니다. 읽을 것은 근거 글이고 산문은 결과
 * 화면에 이미 있습니다. 로드맵을 통째로 싣는 것도 안 됩니다 — 평균 21KB 라
 * 주소에 들어가지 않습니다. **이슈는 제안 단위입니다.**
 * ──────────────────────────────────────────────────────────────────────
 */
export type IssueDraft = {
  title: string;
  /** 심화 제안의 출발점. */
  from?: string;
  steps: string[];
  evidence: { title: string; url: string }[];
  /** 이 제안이 어느 회사·직무에서 나왔는지. 이슈 안에서 출처가 됩니다. */
  source: { companyName: string; jobName: string; url?: string };
};

/** `owner/repo` 또는 GitHub 주소에서 `owner/repo` 만 꺼냅니다. */
export function parseRepo(input: string): string | null {
  const text = input.trim().replace(/\.git$/, "").replace(/\/+$/, "");
  if (!text) return null;
  const fromUrl = text.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+)/i,
  );
  const pair = fromUrl
    ? [fromUrl[1], fromUrl[2]]
    : text.match(/^([^/\s]+)\/([^/\s]+)$/)?.slice(1);
  if (!pair) return null;
  const [owner, repo] = pair;
  return /^[\w.-]+$/.test(owner) && /^[\w.-]+$/.test(repo)
    ? `${owner}/${repo}`
    : null;
}

export function issueBody(draft: IssueDraft): string {
  const { from, steps, evidence, source } = draft;
  const where = source.url
    ? `[${source.companyName} · ${source.jobName}](${source.url})`
    : `${source.companyName} · ${source.jobName}`;

  return [
    ...(from ? [`> ${from}`, ""] : []),
    ...steps.map((step) => `- [ ] ${step}`),
    ...(evidence.length > 0
      ? [
          "",
          "### 근거",
          ...evidence.map((item) => `- [${item.title}](${item.url})`),
        ]
      : []),
    "",
    "---",
    `${where} 에서 가져왔어요 · refactor.me`,
  ].join("\n");
}

/**
 * 이슈 작성 주소. 저장소를 모르면 `null` 이고, 쓰는 쪽이 입력칸을 보여줍니다.
 */
export function issueUrl(repo: string | null, draft: IssueDraft): string | null {
  const slug = repo && parseRepo(repo);
  if (!slug) return null;
  const query = new URLSearchParams({
    title: draft.title,
    body: issueBody(draft),
  });
  return `https://github.com/${slug}/issues/new?${query.toString()}`;
}
