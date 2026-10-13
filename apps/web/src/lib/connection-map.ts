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

/** 추천 로드맵의 한 단계 — 쌓을 경험과, 그 경험이 나오는 이 회사 프로젝트 수. */
export type RoadmapStep = { id: string; projects: number };

/**
 * 추천 로드맵 — 아직 없는 경험 가운데 이 회사 프로젝트에 가장 많이 나오는
 * 것부터 `limit` 개.
 *
 * ── 회사가 자주 쓰는 경험부터 ──────────────────────────────────────────
 *
 * 순서의 이유가 화면만 보고 한 줄로 읽혀야 합니다. "하고 나면 할 수 있는
 * 프로젝트가 가장 많아지는 것"(#333 리뷰)은 수로는 가장 멀리 갔지만(backend
 * 28곳 · 경험 8가지 기준 3단계 뒤 평균 +5.2장) 보이지 않는 다른 프로젝트까지
 * 세어야 나오는 수라 "왜 이게 ① 이지?" 에 답하기 어려웠습니다.
 *
 * 전에는 단계마다 프로젝트 하나를 골라 그 프로젝트의 경험을 모두 얻은 것으로
 * 쳤습니다. 화면이 단계를 경험으로 세고 그 프로젝트를 보여 주지 않게 되자,
 * 같이 얻은 것으로 쳐진 경험이 설명 없이 빠졌습니다(#333 리뷰 — 배민 백엔드 ·
 * 빈 경험이면 ③ `실시간 통신` 이 `성능 병목 개선` 으로 바뀌어 나왔습니다).
 * 그래서 프로젝트를 고르지 않고 `items` 를 그대로 자릅니다. `items` 는 이미
 * "가진 것이 위, 빈 것은 많이 나오는 순(같으면 경험 목록 순)" 입니다.
 */
export function roadmapSteps(map: ConnectionMap, limit = 3): RoadmapStep[] {
  return map.items
    .filter((item) => !item.have)
    .slice(0, limit)
    .map((item) => ({ id: item.id, projects: item.projectCount }));
}
