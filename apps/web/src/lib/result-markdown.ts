import type { Evidence } from "@/types/data";
import type { Picks } from "./suggestion-picks";

/**
 * 결과 화면의 결과물 내보내기 (#300).
 *
 * 범위는 **둘 다**입니다 — 아무것도 고르지 않았으면 이 페이지 전체를, 한 줄이라도
 * 골랐으면 고른 것만 내보냅니다. 체크하지 않은 사람도 결과를 바로 들고 갈 수
 * 있어야 하고, 고른 사람에게 고르지 않은 것까지 얹어 주면 고른 의미가 없습니다.
 *
 * 내보낸 글은 **두 무리로 나눕니다**. 화면이 두 무리로 나뉘어 있는데 글이 한
 * 묶음이면, 붙여 넣은 뒤 어느 카드가 어느 쪽이었는지 다시 알 길이 없습니다.
 *
 * 순서는 고른 순서가 아니라 **화면 순서**입니다. 전에는 고른 순서를 따랐는데,
 * 무리로 나누면 그 순서는 어차피 깨집니다. 화면과 같은 순서여야 글을 화면과
 * 맞춰 볼 수 있습니다.
 *
 * 고르는 단위는 아직 줄입니다. 카드 한 장 단위로 합칠지는 #193 이 정합니다 —
 * 그렇게 정해지면 `picks` 에 그 카드의 줄을 모두 넣어 넘기면 됩니다. 이 파일은
 * 그 결정을 몰라도 되게 "카드 + 그 카드에서 고른 줄" 만 봅니다.
 */

/** 화면 카드 한 장. 신규는 `title`, 심화는 `to` 가 제목이고 `from` 이 출발점입니다. */
export type ExportCard = {
  id: string;
  title: string;
  from?: string;
  steps: string[];
  evidenceIds: string[];
};

export type ExportLink = { title: string; url: string };

export type ExportItem = {
  title: string;
  from?: string;
  steps: string[];
  links: ExportLink[];
};

export type ExportGroup = { title: string; items: ExportItem[] };

export type ExportSelection = {
  scope: "all" | "picked";
  /** 내보내는 할 일 줄 수. */
  count: number;
  groups: ExportGroup[];
};

/**
 * 근거 글 링크. **블로그 글만** 싣습니다.
 *
 * 공고 근거의 `url` 은 개별 공고가 아니라 회사 채용 페이지라(#210) 카드마다 같은
 * 주소가 반복됩니다. 없는 근거 id 는 카드의 `EvidenceLinks` 처럼 건너뜁니다.
 */
function linksOf(
  ids: string[],
  evidence: Record<string, Evidence>,
): ExportLink[] {
  return ids
    .map((id) => evidence[id])
    .filter((e): e is Evidence => !!e && e.source === "blog")
    .map(({ title, url }) => ({ title, url }));
}

/**
 * 고른 줄은 카드의 **지금 `steps`** 에서 셉니다. 탭을 연 채로 데이터가 바뀌어
 * 바구니에 예전 줄이 남아도, 화면에 없는 줄은 내보내지 않습니다 — 카드 머리의
 * `2/6` 이 세는 방식(`countPickedIn`)과 같습니다.
 */
function pickedSteps(card: ExportCard, picks: Picks): string[] {
  const chosen = picks[card.id]?.steps ?? [];
  return card.steps.filter((step) => chosen.includes(step));
}

export function selectExport({
  groups,
  picks,
  evidence,
}: {
  /** 화면에 보이는 순서 그대로의 무리와 카드. */
  groups: { title: string; cards: ExportCard[] }[];
  picks: Picks;
  evidence: Record<string, Evidence>;
}): ExportSelection {
  const anyPicked = groups.some(({ cards }) =>
    cards.some((card) => pickedSteps(card, picks).length > 0),
  );

  const selected = groups
    .map(({ title, cards }) => ({
      title,
      items: cards
        .map((card) => ({
          title: card.title,
          ...(card.from ? { from: card.from } : {}),
          steps: anyPicked ? pickedSteps(card, picks) : card.steps,
          links: linksOf(card.evidenceIds, evidence),
        }))
        .filter((item) => item.steps.length > 0),
    }))
    /* 빈 무리는 절째로 뺍니다. 제목만 남으면 그 자리에 무언가 빠졌다고 읽힙니다. */
    .filter((group) => group.items.length > 0);

  return {
    scope: anyPicked ? "picked" : "all",
    count: selected.reduce(
      (sum, group) =>
        sum + group.items.reduce((n, item) => n + item.steps.length, 0),
      0,
    ),
    groups: selected,
  };
}

/* 링크 글자의 `[` `]` 가 그대로 들어가면 링크가 일찍 닫힙니다. 블로그 글 제목에
   `[번역]` 같은 머리말이 흔합니다. */
function escapeLinkText(text: string): string {
  return text.replace(/[\\[\]]/g, (ch) => `\\${ch}`);
}

/* 주소의 공백 · 괄호는 마크다운 링크를 끊습니다. 이미 인코딩된 `%xx` 는 그대로
   둡니다. */
function escapeLinkUrl(url: string): string {
  return url.replace(
    /[\s()<>]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`,
  );
}

function itemBlock(item: ExportItem): string {
  const lines = [
    `#### ${item.title}`,
    ...(item.from ? [`> 출발점: ${item.from}`] : []),
    ...item.steps.map((step) => `- [ ] ${step}`),
  ];
  if (item.links.length === 0) return lines.join("\n");
  const links = [
    "근거 글",
    ...item.links.map(
      ({ title, url }) => `- [${escapeLinkText(title)}](${escapeLinkUrl(url)})`,
    ),
  ];
  return [lines.join("\n"), links.join("\n")].join("\n\n");
}

export function toResultMarkdown({
  heading,
  sourceUrl,
  groups,
}: {
  heading: string;
  /** 붙여 넣은 글만 보고도 어디서 온 목록인지 알 수 있게 답니다. */
  sourceUrl?: string;
  groups: ExportGroup[];
}): string {
  const blocks = [
    `## ${heading}`,
    ...(sourceUrl ? [`> refactor.me 에서 만든 목록이에요 · ${sourceUrl}`] : []),
    ...groups.map((group) =>
      [`### ${group.title}`, ...group.items.map(itemBlock)].join("\n\n"),
    ),
  ];
  return blocks.join("\n\n").trim();
}

/**
 * 내려받을 파일 이름. 한글 회사 이름 대신 주소에 쓰는 slug 를 씁니다 — 한글
 * 파일명은 OS · 브라우저마다 처리가 달라 깨지거나 바뀌어 저장됩니다.
 */
export function exportFileName(company: string, role: string): string {
  return `refactor-me_${company}_${role}.md`;
}
