"use client";

import { ExportWindow } from "@/components/result/ExportWindow";
import { useOrigin } from "@/lib/use-origin";
import {
  toRoadmapMarkdown,
  type RoadmapSection,
} from "@/lib/roadmap-markdown";

/**
 * 담은 제안을 **화면과 같은 순서의 로드맵**으로 내보냅니다.
 *
 * 원본 결과 화면의 내보내기는 화면의 두 무리를 그대로 옮긴 체크리스트입니다.
 * 여기는 화면의 두 묶음과 같은 순서로 나누고, 바로 시작할 수 있는 카드에는
 * 화면과 같은 말을 붙입니다. 원본이 만들 수 없는 것이고, 그래서 `/me` 를
 * 한 번 더 들를 이유가 됩니다.
 *
 * 창은 원본 결과 화면과 같은 `ExportWindow` 입니다 — 미리보기 말풍선,
 * `md 내려받기`, 복사 아이콘. 단추도 원본과 같은 둘뿐입니다 — 전에는 이
 * 화면에만 `비우기` · `링크 복사` 가 더 있었는데 원본에 맞춰 뺐습니다. 담은
 * 것은 여전히 주소에 실려 있어, 주소창의 주소를 그대로 들고 가면 남습니다
 * (`roadmap-picks.ts`).
 *
 * 그 주소는 글 머리 출처 줄에도 답니다. 원본 결과 화면의 글이 화면 주소를 다는
 * 자리입니다. 붙여 넣은 글이나 내려받은 파일에서 열면 담은 상태 그대로
 * 돌아옵니다 — `링크 복사` 가 하던 일을 단추 없이 합니다(#325 리뷰).
 */
export type PickedItem<G extends string> = {
  id: string;
  title: string;
  from?: string;
  steps: string[];
  group: G;
  /**
   * 화면 카드의 `지금 바로 시작할 수 있어요` 와 같은 말. 없는 카드는 뺍니다.
   */
  ready?: string;
  /** 이 프로젝트를 하면 얻을 경험. 묶음 제목이 아니라 항목 아래에 적습니다. */
  gained?: string;
};

export function RoadmapExport<G extends string>({
  heading,
  fileName,
  sourceHref,
  groupTitles,
  groupOrder,
  picked,
}: {
  heading: string;
  /** 내려받을 파일 이름(`roadmapFileName`). */
  fileName: string;
  /**
   * 담은 것을 실은 이 화면의 주소(`pickedHref`). 앞부분(`https://…`)은
   * 브라우저에서 붙입니다.
   */
  sourceHref: string;
  /** 화면에 쓰인 묶음 머리말 그대로. 글과 화면의 말이 갈리면 안 됩니다. */
  groupTitles: Record<G, string>;
  groupOrder: readonly G[];
  picked: PickedItem<G>[];
}) {
  const sections: RoadmapSection[] = groupOrder.map((group) => {
    const items = picked.filter((item) => item.group === group);
    return {
      title: groupTitles[group],
      items: items.map(({ title, from, steps, ready, gained }) => ({
        title,
        from,
        steps,
        ready,
        gained,
      })),
    };
  });

  const origin = useOrigin();
  const markdown = toRoadmapMarkdown(
    heading,
    sections,
    origin ? origin + sourceHref : undefined,
  );

  return (
    <ExportWindow
      title="refactor.me — roadmap"
      markdown={markdown}
      fileName={fileName}
      picked={picked.length > 0}
      summary={
        <>
          담은 프로젝트 <span className="text-ink">{picked.length}개</span>를
          내 경험 순서로 정리했어요. README·이슈에 그대로 붙여 넣으세요.
        </>
      }
      /* 무엇이 되는지 먼저 말합니다. 고르기 전에 결과물을 알아야 고를지
         말지를 정할 수 있습니다.

         순서는 화면의 두 묶음 그대로라, 위 묶음 설명과 같은 말로 적습니다.
         전에는 "지금 바로 만들 수 있는 것부터" 였는데 세 칸(지금 바로 시작 /
         다음 목표 / 도전해보기) 때의 말입니다. 위 묶음에는 경험이 하나 더
         필요한 카드도 들어 있어, 맨 앞이 늘 바로 만들 수 있는 것은 아닙니다. */
      emptyHint={
        <>
          카드의 별을 눌러 담으면 여기에{" "}
          <span className="text-ink-soft">
            지금 경험에서 바로 이어지는 것부터 순서대로
          </span>{" "}
          정리한 로드맵이 쌓여요.
        </>
      }
    />
  );
}
