import type { Analysis, Evidence } from "@/types/data";

/**
 * 한 영역에서 제목을 몇 개까지 보여 줄지.
 *
 * Area × 공고 매칭이 이름 토큰이 겹치는지로 붙어서 거칠고, 한 영역에 수십~백
 * 건이 걸립니다(메가존 한 영역에 143건). 전부 펼치면 페이지가 공고 제목으로
 * 뒤덮여 정작 제안이 안 보입니다. 몇 개만 보여 줘도 "어떤 일을 뽑고 있나" 는
 * 전해지고, 나머지는 채용 페이지에서 봅니다.
 */
const MAX_TITLES_PER_AREA = 5;

export type DomainPostingGroup = {
  id: string;
  label: string;
  /** 화면에 그릴 제목. `MAX_TITLES_PER_AREA` 까지입니다. */
  postings: Evidence[];
  /** 접힌 나머지 수. 0 이면 다 보여 준 것입니다. */
  hidden: number;
};

export type DomainPostingsView = {
  groups: DomainPostingGroup[];
  /**
   * 이 회사에서 걸린 공고 수. **서로 다른 공고만 셉니다.**
   *
   * 한 공고가 여러 영역에 걸리는 일이 흔해서(LG AI연구원은 두 영역이 같은
   * 34건을 공유) 영역별 수를 그냥 더하면 71건처럼 부풀어 보입니다.
   */
  total: number;
  /** 수집한 날. 화면이 "N월 N일 기준" 이라고 적습니다. 없으면 빈 문자열. */
  collectedAt: string;
};

/**
 * 영역별 공고 근거를 화면이 그릴 모양으로 모읍니다.
 *
 * 공고가 하나도 없으면 `null` 입니다 — 호출부는 아무것도 그리지 않습니다.
 * 공고 데이터가 없는 회사의 화면이 이전과 같아야 하기 때문입니다.
 *
 * 블로그 근거는 걸러 냅니다. 블로그는 회사가 쓴 글이고 공고는 사람을 뽑는
 * 글이라, 한 목록에 두면 무엇을 읽고 있는지 흐려집니다.
 *
 * **링크는 내보내지 않습니다.** 공고 근거의 `url` 은 전부 같은 회사 채용
 * 페이지인데, 그 주소는 이미 `index.json` 의 `careersUrl` 로 사람이 확인해
 * 두었고(#216) 칩 아래 `CareersLink` 가 그립니다. 여기서 한 번 더 내보내면
 * 같은 자리에 같은 문구의 링크가 두 줄 생기고, 출처가 둘이라 값이 어긋날 수도
 * 있습니다 (#210).
 *
 * **같은 제목은 한 영역에서 한 번만 보여 줍니다.** 회사가 같은 자리를 여러
 * 건으로 올리는 일이 있어서(공고 id 는 다른데 제목이 같음) 그대로 두면 같은
 * 줄이 두 번 찍혀 화면이 고장 난 것처럼 보입니다. 읽는 사람에게 둘은 구별되지
 * 않습니다.
 */
export function domainPostingsView(
  domains: Analysis["domains"],
  evidence: Record<string, Evidence>,
): DomainPostingsView | null {
  const groups: DomainPostingGroup[] = [];
  const distinct = new Set<string>();

  for (const domain of domains) {
    const seen = new Set<string>();
    const postings: Evidence[] = [];
    for (const id of domain.evidenceIds) {
      const item = evidence[id];
      if (item?.source !== "job") continue;
      if (seen.has(item.title)) continue;
      seen.add(item.title);
      distinct.add(item.id);
      postings.push(item);
    }
    if (postings.length === 0) continue;
    groups.push({
      id: domain.id,
      label: domain.label,
      postings: postings.slice(0, MAX_TITLES_PER_AREA),
      hidden: Math.max(0, postings.length - MAX_TITLES_PER_AREA),
    });
  }

  if (groups.length === 0) return null;

  return {
    groups,
    total: distinct.size,
    collectedAt: groups[0].postings[0].collectedAt ?? "",
  };
}
