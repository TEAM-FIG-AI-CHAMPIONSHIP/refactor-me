/**
 * data/ 디렉터리가 담고 있는 모양입니다.
 *
 * 계약(contract)이 아니라 웹이 fixture 를 읽기 위해 쓰는 내부 타입입니다.
 * 파이프라인 산출물의 실제 모양은 담당자가 정하며, 그것이 정해지면 이 파일을
 * 거기에 맞춰 고칩니다. 지금 이 타입에 맞춰 파이프라인을 만들라는 뜻이 아닙니다.
 */

/** data/index.json */
export type CompanyIndex = {
  generatedAt: string;
  /** 이 회사×직무 범위를 확정한 PR 번호. fixture 인덱스의 추적용 메타데이터입니다. */
  sourcePullRequests?: number[];
  /** 직무를 노출하기 위한 회사별 최소 evidence 글 수. */
  threshold?: number;
  /**
   * 회사×직무 조합 총수. `data-consistency.test.ts` 가 companies 로 다시 세어
   * 검증합니다. 화면에는 내보이지 않습니다 (#291).
   */
  pairCount?: number;
  companies: Company[];
};

export type Company = {
  /** URL 과 파일 이름에 그대로 쓰입니다. 소문자·숫자·하이픈. */
  slug: string;
  name: string;
  /** public 아래에 둔 회사 로고 경로. 예: /company-logos/example.svg */
  logoSrc?: string;
  /** 로고가 아직 없을 때 보여주는 한 글자 fallback. */
  mark?: string;
  /**
   * 이 회사의 채용 목록 페이지. 공고 하나가 아니라 목록입니다.
   *
   * 값은 공고 크롤러가 실제로 연 주소입니다
   * (`pipeline/experiments/job_postings_crawler`). 공고 하나하나의 주소는
   * 여기 담지 않습니다 — 화면을 굽는 시점과 사람이 보는 시점 사이에 공고가
   * 닫히면 죽은 링크가 되고, 우리는 그걸 알 방법이 없습니다. 목록 페이지는
   * 닫힌 공고를 스스로 걷어내므로 "지금 열린 것"을 회사가 답하게 둡니다.
   *
   * 크롤러가 닿지 못한 회사는 이 필드가 없습니다. 그런 회사는 링크를 아예
   * 그리지 않습니다 — 주소를 추측해서 채우면 틀렸을 때 확인할 길이 없습니다.
   *
   * **어느 값이 어디서 왔는지는 `lib/careers-url.test.ts` 맨 위의 표에
   * 있습니다.** 출처가 두 가지입니다 — 크롤러가 연 주소 22곳, 그리고 크롤러
   * 주소가 목록 페이지가 아니어서 사람이 브라우저로 열어 고친 8곳
   * (`HUMAN_VERIFIED`). 크롤러는 "공고 데이터를 얻을 수 있는 페이지" 를
   * 저장하지 "사람이 목록을 보는 페이지" 를 저장하지 않으니, 새 회사를
   * 넣을 때는 **한 번 열어 보고** 넣으세요 — 30곳 중 8곳이 틀렸습니다.
   */
  careersUrl?: string;
  /** 이 조직이 반복해서 다루는 영역을 한 줄로. */
  summary?: string;
  evidenceCount?: number;
  /** collecting 이면 S1 목업에는 보이지만 결과 페이지 링크를 만들지 않습니다. */
  status: "published" | "collecting";
  jobs?: Job[];
};

export type Job = {
  slug: string;
  name: string;
  evidenceCount?: number;
};

/**
 * data/role-catalog.json
 *
 * `packages/contracts/schemas/role-catalog.schema.json` 을 따릅니다 — 이
 * 파일이 그 계약의 실제 데이터입니다. 상위 직무 네 개는 고정이고, 세부
 * 트랙은 설계 문서(§8)가 예시로 둔 것을 옮겼습니다.
 */
export type RoleCatalog = {
  schemaVersion: 1;
  version: number;
  roles: RoleDefinition[];
};

export type RoleDefinition = {
  id: string;
  label: string;
  description?: string;
  status: "draft" | "published" | "deprecated";
  tracks: TrackDefinition[];
};

export type TrackDefinition = {
  id: string;
  label: string;
  description?: string;
  status: "draft" | "published" | "deprecated";
};

/**
 * 근거 문서 한 건.
 *
 * 본문을 담는 필드가 없습니다. 화면에는 제목·발행일·출처·원문 링크까지만
 * 보여주며 본문을 다시 싣지 않습니다.
 */
export type Evidence = {
  id: string;
  title: string;
  /** YYYY-MM-DD. 정렬에 쓰고 화면에는 연월까지만 보여줍니다. */
  publishedAt: string;
  /** 뉴스는 MVP 범위에서 제외했습니다. */
  source: "blog" | "job";
  /**
   * 원문 주소.
   *
   * **`source: "job"` 은 공고 permalink 가 아니라 회사 채용 페이지입니다**
   * (회사의 `careersUrl` 과 같은 값). 공고는 내려가는데 게시본은 정적으로 한 번
   * 구워 두는 것이라, 개별 공고 주소를 박아 두면 시간이 갈수록 죽은 링크만
   * 남습니다 (#210).
   *
   * 그래서 같은 회사의 공고 근거는 전부 같은 `url` 입니다 — 제목마다 링크를
   * 걸면 같은 주소가 N번 반복됩니다. 목록에는 제목만 쓰고, 링크는 영역 칩
   * 아래 채용 페이지 링크 하나로 갈음합니다.
   */
  url: string;
  /**
   * 공고를 수집한 날 (YYYY-MM-DD). `source: "job"` 에만 붙습니다.
   *
   * 이 근거가 말하는 것은 "**수집 시점에** 이 회사 채용 페이지에 이런 제목의
   * 공고가 있었다" 까지입니다. 지금 열려 있다고는 말하지 않습니다.
   *
   * **지금 화면은 이 값을 쓰지 않습니다.** 공고 제목을 목록으로 그리던 자리를
   * 뺐기 때문입니다(#233 — 매칭이 거칠어 상관없는 공고가 섞였습니다). 제목을
   * 다시 그리게 되면 "언제 기준인지"를 반드시 함께 적어야 해서 값은 남겨 둡니다.
   */
  collectedAt?: string;
};

/** 출처별 근거 건수. 파이프라인이 센 값을 그대로 쓰며 화면에서 다시 세지 않습니다. */
export type EvidenceCounts = {
  blog: number;
  /**
   * 채용 데이터가 없으면 이 필드가 아예 없습니다.
   *
   * **게시본에는 이 필드가 없습니다(#281).** 화면은 #237 부터 그리지 않았고,
   * 채용 공고는 분석 출처가 아니라는 팀 결정으로 데이터에서도 뺐습니다.
   * 타입은 예전 산출물을 읽을 수 있게 남겨 둡니다.
   */
  job?: number;
};

export type Domain = {
  id: string;
  /** 예: 재고 정합성·품절 반영 */
  label: string;
  counts: EvidenceCounts;
  evidenceIds: string[];
};

/** 새로 시작할 것. 만든 게 없어도 착수할 수 있는 제안입니다. */
export type NewSuggestion = {
  id: string;
  title: string;
  body: string;
  /**
   * 구현 목표. 화면은 문단이 아니라 이 목록을 보여줍니다.
   *
   * 문장을 나누는 일은 사람(또는 생성 단계)이 합니다. 화면에서 문장 부호로
   * 자르면 "…가 핵심입니다" 같은 조언까지 할 일로 섞입니다.
   *
   * **순서가 있는 단계가 아니라 줄마다 혼자 읽히는 목록입니다.** 결과 화면은
   * 카드 하나를 통째로 담고(`pickCard`), 이 목록은 카드 안에서 번호 없이
   * 읽기만 하게 둡니다(`StepOutline`, #298). 내보내기는 줄마다 `- [ ]` 한
   * 줄이 됩니다(`/me` 도 제안 단위로 담고 목록은 접어 둡니다). 그래서 각 줄은
   * **혼자 읽어도 뜻이 통해야 합니다** — "그 정책을", "해당 액션은", "자동화
   * 이후에도" 처럼 앞 줄에 기대는 표현을 쓰면, 그 줄만 떼어 읽었을 때 무엇을
   * 가리키는지 사라집니다.
   *
   * 같은 카드 안에서 문구가 겹치면 안 됩니다. 화면이 문구를 React key 로 쓰기
   * 때문에 겹치면 줄이 엉킵니다.
   */
  steps: string[];
  domainId: string;
  /**
   * 이 제안을 **시작하려면 있어야 하는** 경험 항목(`data/experience.json` 의
   * item id). 요구하는 것을 빠짐없이 2~3개 적습니다.
   *
   * 전에 "이 제안이 쓰는 경험" 이라고 적혀 있었는데 계약과 달랐습니다 —
   * `pipeline/src/career_compass_pipeline/C_AN_SCHEMA.md` 가 기준이고, 거기서
   * 이 필드는 전제입니다. "쓰는" 으로 읽으면 개수가 0이어도 이상하지 않지만
   * 전제라면 빠짐없이 적혀 있어야 하고, 화면이 **모자란 개수**로 카드를 세
   * 절에 나누는 것도 전제라는 뜻 위에서만 성립합니다.
   */
  coversItemIds: string[];
  evidenceIds: string[];
  /** 신입 공고에서도 요구되는지. 채용 데이터가 있을 때만 붙습니다. */
  juniorDemand?: boolean;
};

/** 이미 만든 것을 발전시킬 것 — A를 만들었다면 → B. */
export type DeepenSuggestion = {
  id: string;
  from: string;
  to: string;
  body: string;
  /** 해볼 것. NewSuggestion 과 같은 규칙입니다. */
  steps: string[];
  domainId: string;
  /**
   * 이 제안이 전제하는 경험 항목.
   *
   * `from` 이 "…만들었다면" 이므로, 그 경험이 없는 사람에게는 제안 자체가
   * 성립하지 않습니다. 그래서 이쪽은 순서를 바꿉니다 — 전제가 있는 제안이
   * 먼저입니다.
   */
  fromItemIds: string[];
  evidenceIds: string[];
  juniorDemand?: boolean;
};

/** data/published/{회사}/{직무}.json */
export type Analysis = {
  company: { slug: string; name: string };
  job: { slug: string; name: string };
  generatedAt: string;
  /** 수집 기간. YYYY-MM-DD. */
  window: { from: string; to: string };
  domains: Domain[];
  suggestions: {
    new: NewSuggestion[];
    deepen: DeepenSuggestion[];
  };
  evidence: Evidence[];
};

/** data/experience.json — 경험 입력(F-05)이 읽어 체크 항목을 그립니다. */
export type ExperienceCatalog = {
  /**
   * 항목을 추가·삭제·변경하면 올립니다. 브라우저에 저장된 입력의
   * catalogVersion 과 다르면 그 입력은 버립니다 — 사라진 항목 id 가 남아
   * 엉뚱한 결과가 나가는 것을 막습니다.
   */
  version: number;
  groups: ExperienceGroup[];
};

export type ExperienceGroup = {
  id: string;
  title: string;
  caption?: string;
  /** 이 그룹을 보여줄 직무 슬러그. 없으면 모든 직무에 보입니다. */
  appliesTo?: string[];
  items: ExperienceItem[];
};

export type ExperienceItem = {
  id: string;
  label: string;
  description?: string;
  /**
   * 저장소만 보고 판정할 수 있는 항목인가(`data/experience.json`).
   *
   * `false` 면 코드에 드러나지 않는 것입니다 — 성능 병목 개선, 장애 원인
   * 분석처럼 **한 일**이지 **남은 것**이 아닌 항목입니다. 사람은 직접 고를 수
   * 있지만 모델에게는 물어보지 않습니다. 빠져 있으면 판정할 수 있는 것으로
   * 봅니다(카탈로그가 대부분 그렇습니다).
   */
  githubAnalysis?: boolean;
};

/** 사용자가 고른 값. 브라우저에만 저장하고 서버에 보관하지 않습니다. */
export type ExperienceInput = {
  catalogVersion: number;
  /** 최소 개수를 강제하지 않으므로 빈 배열일 수 있습니다. */
  itemIds: string[];
  /** GitHub 사용자명/저장소. 최대 3개. */
  repos?: string[];
};
