"use client";

import { useSyncExternalStore } from "react";
import type { Analysis, Evidence } from "@/types/data";
import { usePicks } from "@/lib/suggestion-picks";
import {
  exportFileName,
  selectExport,
  toResultMarkdown,
} from "@/lib/result-markdown";
import { SUGGESTION_GROUPS } from "@/lib/suggestion-groups";
import { useExperience } from "@/lib/experience-store";
import { groundedFirst, groundedSuggestionIds } from "@/lib/personalize";
import { unfoldedOrder } from "@/lib/suggestion-fold";
import { routes } from "@/lib/routes";
import type { Scope } from "@/lib/picks-scope";
import { ExportWindow } from "./ExportWindow";

/**
 * 결과물을 밖으로 내보냅니다 (#300).
 *
 * 이 서비스에는 로그인이 없습니다. 그래서 진행을 우리가 보관하는 대신,
 * 결과를 마크다운으로 넘겨 각자 쓰는 도구(README, 노션, 이슈)로 가져가게
 * 합니다. 한 번의 방문으로 가치가 끝나야 로그인 없는 서비스가 약속을 지킬 수
 * 있습니다. 카드마다 있던 `GitHub 이슈로 만들기`(#299)도 이것으로 대신합니다 —
 * 카드를 하나씩 넘기는 대신 여러 장을 한 번에 원하는 곳으로 가져갑니다.
 *
 * 담은 프로젝트만 내보냅니다(`selectExport`). 담기 전에는 말풍선 안에 안내만
 * 둡니다. 창 모양 · 복사 · 내려받기는 `ExportWindow` 가 맡습니다 — `/me` 의
 * 로드맵 내보내기와 같은 창입니다.
 *
 * 지금 보고 있는 조합(`scope`)의 바구니만 봅니다. 제목은 이 회사×직무인데
 * 내용에 다른 회사 할 일이 섞이면 붙여 넣은 사람이 그것을 걸러야 합니다.
 */
export function PickedExport({
  scope,
  heading,
  company,
  role,
  suggestions,
  evidence,
  catalogVersion,
}: {
  scope: Scope;
  heading: string;
  company: string;
  role: string;
  suggestions: Analysis["suggestions"];
  evidence: Record<string, Evidence>;
  catalogVersion: number;
}) {
  const picks = usePicks(scope);
  const input = useExperience(catalogVersion);
  const origin = useOrigin();

  /* 글의 순서가 화면과 같아야 붙여 넣은 뒤에도 맞춰 볼 수 있습니다. 두
     무리 모두 다 펼친 화면의 순서 — 펼친 4장 다음에 접혀 있던 카드
     (`unfoldedOrder`) — 를 씁니다. 넘겨받은 순서를 그대로 쓰면 같은 영역이라
     접힌 카드가 글에서만 앞으로 올라옵니다. 심화 무리는 화면
     (`DeepenSuggestions`)처럼 경험과 맞는 카드부터 두고, 그 카드부터 펼칩니다. */
  const grounded = groundedSuggestionIds(
    suggestions.deepen.map((s) => ({ id: s.id, itemIds: s.fromItemIds })),
    input,
  );
  const newCards = unfoldedOrder(suggestions.new);
  const deepen = unfoldedOrder(groundedFirst(suggestions.deepen, grounded), {
    first: grounded,
  });

  const selection = selectExport({
    groups: [
      {
        title: SUGGESTION_GROUPS.new.title,
        cards: newCards.map((s) => ({
          id: s.id,
          title: s.title,
          steps: s.steps,
          evidenceIds: s.evidenceIds,
        })),
      },
      {
        title: SUGGESTION_GROUPS.deepen.title,
        cards: deepen.map((s) => ({
          id: s.id,
          title: s.to,
          from: s.from,
          steps: s.steps,
          evidenceIds: s.evidenceIds,
        })),
      },
    ],
    picks,
    evidence,
  });

  const markdown = toResultMarkdown({
    heading,
    /* 서버에서 그릴 때는 주소의 앞부분을 모릅니다. 출처 줄은 브라우저에서
       채웁니다 — 복사 · 내려받기는 어차피 브라우저에서만 일어납니다. */
    sourceUrl: origin ? origin + routes.companyResult(company, role) : undefined,
    groups: selection.groups,
  });

  const fileName = exportFileName(company, role);

  /* 담는 단위는 카드(프로젝트) 하나라(#298), 사람에게는 줄 수가 아니라
     프로젝트 수로 말합니다. */
  const projects = selection.groups.reduce(
    (sum, group) => sum + group.items.length,
    0,
  );

  return (
    <ExportWindow
      title="refactor.me — export"
      markdown={markdown}
      fileName={fileName}
      picked={selection.count > 0}
      summary={
        <>
          담은 프로젝트 <span className="text-ink">{projects}개</span>를
          정리했어요. README·이슈·노션에 그대로 붙여 넣으세요.
        </>
      }
      emptyHint={
        <>
          카드의 별을 눌러 담으면 여기에{" "}
          <span className="text-ink-soft">
            README·이슈에 그대로 붙일 체크리스트
          </span>
          가 쌓여요.
        </>
      }
    />
  );
}

const noSubscribe = () => () => {};

/** 브라우저에서만 아는 주소 앞부분. 서버 렌더에서는 빈 문자열입니다. */
function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );
}
