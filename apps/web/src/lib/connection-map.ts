/**
 * 연결 지도(`/me/map`)의 그래프 — 회사가 겪은 문제(근거 글) → 그 문제와 닿는
 * 경험 → 다음에 만들 프로젝트.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 문제 → 경험 선은 데이터에 바로 있지 않습니다
 *
 * 분석 파일에는 프로젝트마다 근거 글(`evidenceIds`)과 요구 경험(`coversItemIds`
 * · `fromItemIds`)만 있습니다. 그래서 "이 근거 글을 인용한 프로젝트가 이 경험을
 * 요구한다" 를 거쳐 선을 만듭니다. 선마다 어느 프로젝트를 거쳤는지(`via`)를
 * 들고 있어, 프로젝트 하나를 골랐을 때 **그 프로젝트를 거친 선만** 켤 수
 * 있습니다 — 양 끝이 켜졌다고 다 켜면 다른 프로젝트가 만든 선까지 켜집니다.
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

export type MapFocus =
  | { kind: "problem"; id: string }
  | { kind: "item"; id: string }
  | { kind: "project"; id: string };

/**
 * 노드 하나를 골랐을 때 켤 길. 노드 키는 `${kind}:${id}`, 선 키는
 * `${from}>${to}` 입니다.
 *
 *   문제    그 글을 인용한 프로젝트, 그 프로젝트들의 경험
 *   경험    그 경험을 요구하는 프로젝트, 그 프로젝트들이 인용한 글
 *   프로젝트 그 프로젝트의 글과 경험
 *
 * 선은 켜진 프로젝트를 거친 것만 켭니다(`via`). 경험을 골랐을 때 문제 → 경험
 * 선은 그 경험으로 들어오는 것만입니다 — 켜진 프로젝트의 다른 경험까지 켜면
 * 고른 경험이 묻힙니다.
 */
export function focusPath(
  map: ConnectionMap,
  focus: MapFocus,
): { nodes: Set<string>; edges: Set<string> } {
  const projects = new Set<string>();
  if (focus.kind === "project") projects.add(focus.id);
  if (focus.kind === "item") {
    for (const edge of map.itemProject) {
      if (edge.from === focus.id) projects.add(edge.to);
    }
  }
  if (focus.kind === "problem") {
    for (const edge of map.problemItem) {
      if (edge.from === focus.id) edge.via.forEach((id) => projects.add(id));
    }
  }

  const nodes = new Set<string>([`${focus.kind}:${focus.id}`]);
  const edges = new Set<string>();
  for (const id of projects) nodes.add(`project:${id}`);

  for (const edge of map.itemProject) {
    if (!projects.has(edge.to)) continue;
    if (focus.kind === "item" && edge.from !== focus.id) continue;
    nodes.add(`item:${edge.from}`);
    edges.add(`${edge.from}>${edge.to}`);
  }
  for (const edge of map.problemItem) {
    if (!edge.via.some((id) => projects.has(id))) continue;
    if (focus.kind === "problem" && edge.from !== focus.id) continue;
    if (focus.kind === "item" && edge.to !== focus.id) continue;
    if (!nodes.has(`item:${edge.to}`)) continue;
    nodes.add(`problem:${edge.from}`);
    edges.add(`${edge.from}>${edge.to}`);
  }
  return { nodes, edges };
}

/**
 * 지도를 열면 먼저 그려 보이는 **대표 길** 하나 — 문제 하나 → 그 프로젝트의
 * 경험 → 프로젝트 하나.
 *
 * 지도 전체를 한꺼번에 깔면 선이 수십 개라 눈이 따라갈 곳이 없습니다. 그래서
 * 이 사람에게 가장 말이 되는 길 하나를 먼저 긋고, 나머지는 그 뒤에 깝니다.
 *
 * 고르는 순서는
 *   1 해 본 경험이 하나라도 들어가는 프로젝트 — "내 경험이 닿는 곳" 이 있어야
 *     이야기가 섭니다
 *   2 가장 많이 필요한 빈 경험(`items` 의 첫 빈 경험)을 채우는 프로젝트 —
 *     `/me` 의 `다음에 해 볼 경험` 1순위와 같습니다
 *   3 새로 얻을 경험이 적은 프로젝트 — 길이 짧아야 한눈에 읽힙니다
 * 이고, 같으면 지도 순서입니다. 문제는 그 프로젝트가 처음 인용한 글입니다.
 *
 * 경험이 하나도 안 이어지는 프로젝트뿐이면 길이 서지 않아 `null` 입니다.
 */
export function featuredPath(map: ConnectionMap): {
  problemId: string;
  haveIds: string[];
  missingIds: string[];
  projectId: string;
} | null {
  const have = new Set(map.items.filter((i) => i.have).map((i) => i.id));
  const topMissing = map.items.find((i) => !i.have)?.id;
  const itemsOf = (projectId: string) =>
    map.itemProject.filter((e) => e.to === projectId).map((e) => e.from);

  const ranked = map.projects
    .map((project, index) => {
      const items = itemsOf(project.id);
      return {
        project,
        index,
        items,
        touches: items.some((id) => have.has(id)),
        fillsTop: topMissing !== undefined && items.includes(topMissing),
      };
    })
    .filter((row) => row.items.length > 0)
    .sort(
      (a, b) =>
        Number(b.touches) - Number(a.touches) ||
        Number(b.fillsTop) - Number(a.fillsTop) ||
        a.project.gainedIds.length - b.project.gainedIds.length ||
        a.index - b.index,
    );
  const best = ranked[0];
  if (!best) return null;

  /* 그 프로젝트를 거쳐 이 경험들로 이어지는 문제 가운데, 지도에서 먼저 나온 것. */
  const problemId = map.problems.find((p) =>
    map.problemItem.some(
      (e) => e.from === p.id && e.via.includes(best.project.id),
    ),
  )?.id;
  if (!problemId) return null;

  /* 경험 순서는 지도의 가운데 열 순서와 같게 둡니다 — 선이 위에서부터 그어집니다. */
  const order = map.items.map((i) => i.id);
  const sorted = [...best.items].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b),
  );
  return {
    problemId,
    haveIds: sorted.filter((id) => have.has(id)),
    missingIds: sorted.filter((id) => !have.has(id)),
    projectId: best.project.id,
  };
}

/**
 * 그릴 때의 순서 — 선이 덜 엉키도록 문제와 프로젝트를 다시 세웁니다.
 *
 * 문제를 처음 인용된 순서, 프로젝트를 얻을 경험 수 순서로 두면 선이 가운데
 * 열을 위아래로 가로질러 지도가 실타래처럼 보였습니다. 그래서 각 문제 · 프로젝트를
 * **이어진 경험들의 평균 자리**(barycenter)로 줄 세웁니다. 이어진 경험이
 * 위쪽이면 위로, 아래쪽이면 아래로 갑니다.
 *
 * 가운데 경험 열은 그대로 둡니다 — "해 본 것 → 많이 필요한 것" 순서가 뜻을
 * 갖고 있어서입니다. 평균이 같으면 원래 순서를 지키고, 이어진 경험이 없는
 * 노드는 맨 뒤입니다.
 */
export function untangle(map: ConnectionMap): ConnectionMap {
  const at = new Map(map.items.map((item, index) => [item.id, index]));
  const center = (ids: string[]) => {
    const spots = ids.flatMap((id) => at.get(id) ?? []);
    return spots.length > 0
      ? spots.reduce((sum, n) => sum + n, 0) / spots.length
      : Number.POSITIVE_INFINITY;
  };
  const byCenter = <T extends { id: string }>(
    nodes: T[],
    itemsOf: (id: string) => string[],
  ) =>
    nodes
      .map((node, index) => ({ node, index, c: center(itemsOf(node.id)) }))
      .sort((a, b) => a.c - b.c || a.index - b.index)
      .map(({ node }) => node);

  return {
    ...map,
    problems: byCenter(map.problems, (id) =>
      map.problemItem.filter((e) => e.from === id).map((e) => e.to),
    ),
    projects: byCenter(map.projects, (id) =>
      map.itemProject.filter((e) => e.to === id).map((e) => e.from),
    ),
  };
}
