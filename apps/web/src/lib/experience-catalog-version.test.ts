import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getExperienceCatalog } from "@/lib/data";

/**
 * 카탈로그 내용이 바뀌면 `version` 도 같이 오르게 만드는 자입니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 필요한가 — 한 번 어긋난 적이 있습니다(#196).
 *
 * `#158`(70da41d)이 항목 9개를 교체하고 라벨 44개를 바꿨는데 `version` 은 3
 * 그대로였습니다. 버전은 그다음 커밋에서 올랐고, 그 커밋은 id·라벨을 하나도
 * 안 건드렸습니다.
 *
 * `version` 은 세 곳이 기대는 유일한 값입니다.
 *
 *   서버 분석 캐시   키에 catalogVersion 이 들어감  → 옛 판정을 계속 재사용
 *   저장된 경험 입력  useExperience(catalogVersion) → 없어진 id 를 품은 채 생존
 *   세션의 후보      candidatesForCatalog()        → 옛 문장이 새 라벨 옆에
 *
 * 셋 다 "버전이 다르면 버린다" 로 지켜지는데, **버전을 올리는 일만 사람 손에**
 * 달려 있었습니다. 그 한 칸을 여기서 메웁니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 지문은 **id 와 라벨**로 만듭니다. 설명(`description`)은 넣지 않습니다 —
 * 문장을 다듬는 일은 자주 있고 그때마다 버전을 올리면 사용자의 입력이 이유
 * 없이 버려집니다. 화면에 뜻으로 보이는 것은 라벨이고, 판정이 붙는 것은
 * id 입니다.
 */
const FINGERPRINT = {
  version: 4,
  /** id·라벨을 정렬해 이어 붙인 것의 sha256. 아래 실패 문구가 갱신법입니다. */
  hash: "2608a123778d468638066152f58d48632690a29e3c9d61885708a55b9ef0d0c5",
} as const;

function fingerprint(): string {
  const catalog = getExperienceCatalog();
  const lines = catalog.groups
    .flatMap((group) => group.items.map((item) => `${item.id}\t${item.label}`))
    .sort();
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}

describe("경험 카탈로그 버전", () => {
  it("내용이 바뀌면 version 도 올라 있다", () => {
    const catalog = getExperienceCatalog();

    /* 둘을 한 자에서 봅니다. 따로 두면 "지문만 갱신하고 버전은 안 올리는"
       손쉬운 통과가 생깁니다. */
    expect({ version: catalog.version, hash: fingerprint() }).toEqual({
      version: FINGERPRINT.version,
      hash: FINGERPRINT.hash,
    });
  });
});

/*
 * 이 자가 깨졌다면 — data/experience.json 의 id 나 라벨을 바꾼 것입니다.
 *
 *   1. data/experience.json 의 `version` 을 1 올립니다.
 *   2. 위 FINGERPRINT 의 version 과 hash 를 새 값으로 바꿉니다.
 *      (실패 메시지의 received 쪽에 둘 다 찍혀 있습니다)
 *
 * 버전을 올리면 사용자가 저장해 둔 경험 입력이 버려집니다. 그것이 맞습니다 —
 * 뜻이 바뀐 항목을 옛 선택으로 들고 있는 것보다 낫습니다.
 */
