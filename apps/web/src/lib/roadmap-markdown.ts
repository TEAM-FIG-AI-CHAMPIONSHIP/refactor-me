/**
 * 담은 제안을 **화면과 같은 순서의 로드맵**으로 내보냅니다.
 *
 * 원본 결과 화면의 내보내기(`result-markdown.ts`)는 화면의 두 무리를 그대로
 * 옮긴 체크리스트입니다. `/me` 는 원본이 만들 수 없는 것을 하나 갖고
 * 있습니다 — **순서**입니다. 같은 제안을 두 묶음(지금 경험에서 바로 이어지는
 * 것 / 새로운 영역으로 넓히는 것)으로 나눠 두고, 바로 시작할 수 있는 카드에는
 * 화면과 같은 말을 붙입니다. 그 구분과 순서를 글에 싣습니다.
 *
 * 그래서 `/me` 는 원본의 부분집합이 아니라 상위집합이 되고, 같은 제안을 두 번
 * 빼 갈 이유가 생깁니다.
 *
 * 묶음 머리말은 화면에 쓰인 말과 **글자까지 같습니다**. 붙여 넣은 글을 나중에
 * 다시 보고 화면과 맞춰 볼 사람이 있습니다.
 */
export type RoadmapItem = {
  title: string;
  /** 심화 제안의 출발점. 신규에는 없습니다. */
  from?: string;
  /**
   * 화면 카드의 `지금 바로 시작할 수 있어요` 와 글자까지 같은 말.
   * 부르는 쪽이 화면 문구를 넘깁니다 — 여기서 다시 적으면 둘이 갈립니다.
   */
  ready?: string;
  /**
   * 이 프로젝트를 하면 얻을 경험. 칸 제목이 아니라 이 항목 아래에 둡니다.
   * 칸에 프로젝트가 둘 이상이면 얻는 경험이 서로 달라, 절 제목에 하나만
   * 적으면 담은 개수에 따라 모양이 바뀝니다.
   */
  gained?: string;
  steps: string[];
};

export type RoadmapSection = {
  /** 화면의 칸 제목과 같은 말. */
  title: string;
  /** "한 걸음" 역량처럼 칸 제목에 덧붙는 말. */
  note?: string;
  items: RoadmapItem[];
};

/**
 * 빈 칸은 넣지 않습니다. 할 일이 없는 절이 제목만 달고 남으면, 붙여 넣은
 * 사람이 그 자리에 무언가 빠졌다고 읽습니다.
 */
export function toRoadmapMarkdown(
  heading: string,
  sections: RoadmapSection[],
  /**
   * 담은 것을 실은 `/me` 주소(`pickedHref`). 제목 바로 아래 출처 줄에 답니다 —
   * 원본 결과 화면 내보내기(`result-markdown.ts`)의 출처 줄과 같은 꼴입니다.
   * 서버에서 그릴 때는 주소 앞부분을 몰라 비웁니다.
   */
  sourceUrl?: string,
): string {
  const blocks = sections
    .filter((section) => section.items.length > 0)
    .map((section) => {
      const title = section.note
        ? `### ${section.title} — ${section.note}`
        : `### ${section.title}`;
      const items = section.items.map((item) =>
        [
          `#### ${item.title}`,
          ...(item.from ? [`> ${item.from}`] : []),
          ...(item.ready ? [`> ${item.ready}`] : []),
          ...(item.gained ? [`> 얻을 경험: ${item.gained}`] : []),
          ...item.steps.map((step) => `- [ ] ${step}`),
        ].join("\n"),
      );
      return [title, ...items].join("\n\n");
    });

  return [
    `## ${heading}`,
    ...(sourceUrl ? [`> refactor.me 에서 만든 로드맵이에요 · ${sourceUrl}`] : []),
    ...blocks,
  ]
    .join("\n\n")
    .trim();
}

/**
 * 내려받을 파일 이름. 결과 화면 내보내기(`exportFileName`)와 같은 꼴에 `_roadmap`
 * 을 붙입니다 — 같은 회사×직무에서 두 화면의 글을 받아도 서로 덮어쓰지 않고,
 * 이름만 보고 어느 화면에서 받은 글인지 알 수 있습니다.
 */
export function roadmapFileName(company: string, role: string): string {
  return `refactor-me_${company}_${role}_roadmap.md`;
}
