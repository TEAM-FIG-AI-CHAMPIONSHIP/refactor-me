/**
 * `/me` 의 `추천 로드맵` 이 읽는 그래프 — 회사가 겪은 문제(근거 글) →
 * 그 문제와 닿는 경험 → 다음에 만들 프로젝트.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 문제 → 경험 선은 데이터에 바로 있지 않습니다
 *
 * 분석 파일에는 프로젝트마다 근거 글(`evidenceIds`)과 요구 경험(`coversItemIds`
 * · `fromItemIds`)만 있습니다. 그래서 "이 근거 글을 인용한 프로젝트가 이 경험을
 * 요구한다" 를 거쳐 선을 만듭니다. 선마다 어느 프로젝트를 거쳤는지(`via`)를
 * 들고 있어, 길 하나를 고를 때 **그 프로젝트를 거친 문제**만 고릅니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 경험은 이 직무에서 고를 수 있는 것(`candidateItemIds`)만 둡니다. `/me` 의
 * 칩과 같은 범위입니다 — 다른 직무 항목은 경험 입력 화면에서 찾을 수 없습니다.
 */

export type MapInputProject = {
  id: string;
  title: string;
  evidenceIds: string[];
  itemIds: string[];
};

export type MapInputEvidence = {
  id: string;
  title: string;
  url: string;
  source: "blog" | "job";
};

export type MapItem = {
  id: string;
  /** 고른 경험인지. 아니면 아직 비어 있는 경험입니다. */
  have: boolean;
  /** 이 경험을 요구하는 프로젝트 수. */
  projectCount: number;
};

export type MapProject = {
  id: string;
  title: string;
  /** 이 프로젝트로 얻는 경험(아직 안 해 본 것). */
  gainedIds: string[];
};

/** 두 노드를 잇는 선. `via` 는 이 선을 만든 프로젝트입니다. */
export type MapEdge = { from: string; to: string; via: string[] };

export type ConnectionMap = {
  problems: MapInputEvidence[];
  items: MapItem[];
  projects: MapProject[];
  /** 문제 → 경험. 프로젝트를 거쳐 만든 선입니다. */
  problemItem: MapEdge[];
  /** 경험 → 프로젝트. */
  itemProject: MapEdge[];
};

export function connectionMap({
  projects,
  evidence,
  chosen,
  candidateItemIds,
}: {
  projects: MapInputProject[];
  evidence: MapInputEvidence[];
  chosen: string[];
  candidateItemIds: string[];
}): ConnectionMap {
  const have = new Set(chosen);
  const candidate = new Set(candidateItemIds);
  const evidenceById = new Map(evidence.map((item) => [item.id, item]));

  /* 프로젝트마다 지도에 올릴 경험. 직무 밖 항목은 뺍니다. */
  const itemsOf = new Map(
    projects.map((p) => [
      p.id,
      [...new Set(p.itemIds)].filter((id) => candidate.has(id)),
    ]),
  );
  const evidenceOf = new Map(
    projects.map((p) => [
      p.id,
      [...new Set(p.evidenceIds)].filter((id) => evidenceById.has(id)),
    ]),
  );

  /* 문제는 프로젝트가 인용한 것만, 처음 인용된 순서로. 인용되지 않은 근거 글은
     어느 경험과도 이어지지 않아 지도에서 떠 있게 됩니다. */
  const problemIds: string[] = [];
  for (const p of projects) {
    for (const id of evidenceOf.get(p.id) ?? []) {
      if (!problemIds.includes(id)) problemIds.push(id);
    }
  }

  const count = new Map<string, number>();
  for (const ids of itemsOf.values()) {
    for (const id of ids) count.set(id, (count.get(id) ?? 0) + 1);
  }
  /* 가진 경험이 위, 비어 있는 경험이 아래입니다. 이야기 순서(닿는 곳 → 빈칸)와
     같습니다. 비어 있는 것은 많이 들어가는 것부터 — `/me` 의 `다음에 해 볼
     경험` 과 같은 순서입니다. 같은 수끼리는 경험 목록 순서입니다. */
  const itemIds = candidateItemIds.filter((id) => count.has(id));
  const items: MapItem[] = [
    ...itemIds.filter((id) => have.has(id)),
    ...itemIds
      .filter((id) => !have.has(id))
      .sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0)),
  ].map((id) => ({ id, have: have.has(id), projectCount: count.get(id) ?? 0 }));

  /* 프로젝트는 얻을 경험이 적은 것부터 — `/me` 카드 순서와 같습니다. */
  const mapProjects: MapProject[] = projects
    .map((p) => ({
      id: p.id,
      title: p.title,
      gainedIds: (itemsOf.get(p.id) ?? []).filter((id) => !have.has(id)),
    }))
    .sort((a, b) => a.gainedIds.length - b.gainedIds.length);

  const edges = (pairs: [string, string, string][]) => {
    const byKey = new Map<string, MapEdge>();
    for (const [from, to, via] of pairs) {
      const key = `${from}>${to}`;
      const edge = byKey.get(key) ?? { from, to, via: [] };
      if (!edge.via.includes(via)) edge.via.push(via);
      byKey.set(key, edge);
    }
    return [...byKey.values()];
  };

  return {
    problems: problemIds.flatMap((id) => evidenceById.get(id) ?? []),
    items,
    projects: mapProjects,
    problemItem: edges(
      projects.flatMap((p) =>
        (evidenceOf.get(p.id) ?? []).flatMap((e) =>
          (itemsOf.get(p.id) ?? []).map(
            (i) => [e, i, p.id] as [string, string, string],
          ),
        ),
      ),
    ),
    itemProject: edges(
      projects.flatMap((p) =>
        (itemsOf.get(p.id) ?? []).map(
          (i) => [i, p.id, p.id] as [string, string, string],
        ),
      ),
    ),
  };
}

/** 추천 로드맵의 한 단계. */
export type RoadmapStep = {
  projectId: string;
  /** 이 프로젝트가 나온 회사 문제(근거 글). */
  problemId: string;
  /** 이 프로젝트에 필요한 경험 가운데 이미 해 본 것. */
  haveIds: string[];
  /** 이 단계에서 새로 얻는 경험. */
  gainedIds: string[];
  /** 이 단계를 마치면 바로 할 수 있게 되는 프로젝트 수(앞 단계 포함 누적). */
  readyAfter: number;
};

/**
 * 추천 로드맵 — 이 순서대로 하면 이 회사 프로젝트를 몇 개나 바로 할 수 있게
 * 되는지.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 순서인가
 *
 * 빈 경험마다 길을 하나씩 보여 줄 때는 서로 바꿔 보는 선택지일 뿐, 따라가면
 * 무엇이 달라지는지를 말하지 않았습니다. 단계마다 앞에서 얻은 경험을 가진
 * 것으로 치고 다음 프로젝트를 고르면, 뒤로 갈수록 더할 경험이 줄고 **바로 할
 * 수 있는 프로젝트가 쌓입니다**. 그 수가 로드맵을 따라갈 이유입니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ── 경험이 아니라 프로젝트로 고릅니다(#333 리뷰) ──────────────────────
 *
 * 처음에는 "가장 많이 필요한 빈 경험" 을 먼저 정하고 그 경험을 채우는
 * 프로젝트를 골랐습니다. 단계마다 **바로 할 수 있게 되는 프로젝트가 가장
 * 많이 늘어나는 프로젝트**를 곧장 고르는 쪽이 더 멀리 갑니다 — backend 28곳 ·
 * 경험 8가지 기준으로 3단계 뒤 늘어난 수가 평균 4.0 → 5.2장, 전체 대비
 * 61% → 75% 였고, 지금 0장인 10곳은 3단계 뒤 4.1 → 5.8장이었습니다.
 *
 * 단계마다
 *   1 아직 고르지 않았고 새로 얻을 경험이 있는 프로젝트 가운데, 하고 나면
 *     바로 할 수 있는 프로젝트 수가 가장 많아지는 것
 *   2 같으면 새로 얻을 경험이 적은 것 — 한 단계가 짧아야 시작합니다
 *   3 그래도 같으면 가진 경험이 닿는 것, 그다음 지도 순서
 *   4 문제는 그 프로젝트를 거친 선이 있는 글 가운데 처음 나온 것
 * 입니다. 새로 얻을 경험이 있는 프로젝트가 더 없거나 `limit` 에 닿으면
 * 멈춥니다.
 *
 * 이렇게 고르면 뒤 단계 프로젝트에 앞 단계에서 얻은 경험이 들어가는 일은
 * 없습니다. 그런 프로젝트가 있었다면 앞 단계에서 이미 더 많이 열어 줬을 것이라
 * 먼저 골랐을 것입니다. 그래서 단계의 "이미 해 본 경험" 은 늘 처음부터 가진
 * 것입니다.
 *
 * "바로 할 수 있다" 는 필요한 경험(이 직무에서 고를 수 있는 것)을 모두 가진
 * 프로젝트입니다 — `/me` 의 `이미 해 본 경험으로 할 수 있는 프로젝트` 와 같은
 * 기준입니다.
 */
export function roadmapSteps(
  map: ConnectionMap,
  limit = 3,
): { readyNow: number; total: number; steps: RoadmapStep[] } {
  const itemsOf = new Map(
    map.projects.map((p) => [
      p.id,
      map.itemProject.filter((e) => e.to === p.id).map((e) => e.from),
    ]),
  );
  const order = new Map(map.items.map((item, index) => [item.id, index]));
  const byOrder = (a: string, b: string) =>
    (order.get(a) ?? 0) - (order.get(b) ?? 0);

  const owned = new Set(map.items.filter((i) => i.have).map((i) => i.id));
  const readyCount = () =>
    map.projects.filter((p) => {
      const items = itemsOf.get(p.id) ?? [];
      return items.length > 0 && items.every((id) => owned.has(id));
    }).length;

  const readyNow = readyCount();
  const used = new Set<string>();
  const steps: RoadmapStep[] = [];

  while (steps.length < limit) {
    /* 이 프로젝트를 하고 나면 바로 할 수 있는 프로젝트가 몇 개가 되는지. */
    const readyIf = (gained: string[]) =>
      map.projects.filter((p) => {
        const items = itemsOf.get(p.id) ?? [];
        return (
          items.length > 0 &&
          items.every((id) => owned.has(id) || gained.includes(id))
        );
      }).length;

    const best = map.projects
      .map((project, index) => {
        const items = itemsOf.get(project.id) ?? [];
        const gained = items.filter((id) => !owned.has(id));
        return {
          project,
          index,
          items,
          gained,
          after: readyIf(gained),
          touches: items.some((id) => owned.has(id)),
        };
      })
      .filter((row) => !used.has(row.project.id) && row.gained.length > 0)
      .sort(
        (a, b) =>
          b.after - a.after ||
          a.gained.length - b.gained.length ||
          Number(b.touches) - Number(a.touches) ||
          a.index - b.index,
      )[0];
    if (!best) break;

    const problemId = map.problems.find((p) =>
      map.problemItem.some(
        (e) => e.from === p.id && e.via.includes(best.project.id),
      ),
    )?.id;
    used.add(best.project.id);
    if (!problemId) continue;

    const haveIds = best.items.filter((id) => owned.has(id)).sort(byOrder);
    const gainedIds = [...best.gained].sort(byOrder);
    for (const id of gainedIds) owned.add(id);
    steps.push({
      projectId: best.project.id,
      problemId,
      haveIds,
      gainedIds,
      readyAfter: readyCount(),
    });
  }

  return { readyNow, total: map.projects.length, steps };
}
