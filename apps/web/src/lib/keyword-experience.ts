/**
 * ⚠️ 카탈로그 버전 3 부터 이 표는 아무것도 맞히지 못합니다. 여기 적힌 id 는 전부 옛
 * 카탈로그(버전 2)의 것이고, 새 카탈로그는 옛 id 를 하나도 재사용하지 않습니다.
 * `itemIdsFromRepositoryKeywords` 가 카탈로그에 있는 id 만 남기므로 빈 목록이 나오고,
 * 자동 체크는 조용히 멈춥니다 — 터지지는 않습니다.
 *
 * 되살리려면 새 id 로 다시 적어야 하는데, 그 전에 설계 §6 을 보십시오. "기술 키워드에서
 * 경험을 직접 매핑" 하는 방식은 거기서 이미 기각됐습니다. Kafka 가 있다는 사실이 그
 * 사람이 메시징을 구현했다는 증거는 아니고, §5.1 의 "모든 후보는 사용자의 확인을 거쳐야
 * 한다" 와도 어긋납니다(지금 자동 체크는 확인 없이 그냥 켜집니다). 대신 §14 의 확인
 * 화면이 그 자리를 맡습니다.
 *
 * 2단계가 남기는 건 경험 카드 id가 아니라 표준 기술 키워드(자유 텍스트)다.
 * 3단계는 그 키워드를 카탈로그 item id로 옮길 때만 초기 체크에 쓴다.
 *
 * 매핑은 알려진 키워드만 보수적으로 연결한다. 확신할 수 없으면 체크하지 않는다.
 */

const KEYWORD_TO_ITEM_IDS: Record<string, readonly string[]> = {
  Express: ["crud", "rest-api"],
  NestJS: ["crud", "rest-api", "microservices"],
  Django: ["crud", "rest-api"],
  FastAPI: ["crud", "rest-api"],
  Flask: ["crud", "rest-api"],
  "Spring Boot": ["crud", "rest-api"],
  PostgreSQL: ["db-design", "sql-analytics"],
  MySQL: ["db-design", "sql-analytics"],
  MongoDB: ["db-design"],
  Prisma: ["db-design"],
  TypeORM: ["db-design"],
  SQLAlchemy: ["db-design"],
  Kafka: ["big-data", "messaging-queue", "data-pipeline", "data-pipeline-ai"],
  Celery: ["messaging-queue", "data-pipeline", "data-pipeline-ai"],
  GraphQL: ["rest-api"],
  Redis: ["realtime"],
  React: ["crud", "component-ui", "state-management"],
  "Next.js": ["crud", "routing-ssr"],
  Vue: ["crud", "component-ui"],
  "Tailwind CSS": ["design-system"],
  Jest: ["testing-fe"],
};

export function itemIdsFromRepositoryKeywords(
  repositoryKeywords: Record<string, string[]> | undefined,
  allowedItemIds: ReadonlySet<string>,
): string[] {
  if (!repositoryKeywords) return [];

  const found = new Set<string>();
  for (const keywords of Object.values(repositoryKeywords)) {
    for (const keyword of keywords) {
      for (const id of KEYWORD_TO_ITEM_IDS[keyword] ?? []) {
        if (allowedItemIds.has(id)) found.add(id);
      }
    }
  }
  return [...found];
}
