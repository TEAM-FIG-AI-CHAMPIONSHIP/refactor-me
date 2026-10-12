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
 *   세션의 후보      currentCandidates()        → 옛 문장이 새 라벨 옆에
 *
 * 셋 다 "버전이 다르면 버린다" 로 지켜지는데, **버전을 올리는 일만 사람 손에**
 * 달려 있었습니다. 그 한 칸을 여기서 메웁니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/**
 * 지문이 보는 것 — **프롬프트에 실리는 카탈로그 값 전부**입니다.
 *
 * 처음에는 id 와 라벨만 봤습니다. 리뷰(#197)에서 그것으로는 모자란다는 것이
 * 드러났습니다 — `renderExperienceCatalogForPrompt()` 는 설명과 그룹 제목까지
 * 실어 보내고, `appliesTo` 는 **어느 그룹이 실리는지 자체**를 정합니다. 셋 중
 * 무엇이 바뀌어도 모델이 본 목록이 달라지는데 지문은 안 움직였습니다.
 *
 * 설명을 빼 둔 원래 이유("화면 문장이라 자주 다듬는다")는 이 코드베이스에서
 * 성립하지 않습니다. 설명은 화면에만 있는 것이 아니라 **판정의 근거로
 * 들어갑니다.** 설명 한 문장을 다른 뜻으로 고치면 그것을 읽고 쓰인
 * `statement` 와 `confirmationQuestion` 이 낡습니다.
 *
 * 대가가 있습니다 — **설명만 다듬어도 버전이 올라 사용자가 저장해 둔 경험
 * 입력이 버려집니다.** `version` 하나가 "입력을 버릴 기준" 과 "판정을 버릴
 * 기준" 을 겸하고 있어서 생기는 일이고, 둘을 가르려면 값을 하나 더 두어야
 * 합니다(#196). 지금은 **판정 쪽에 맞춰 넓게 잡습니다** — 낡은 판정을 남기는
 * 쪽이 입력을 다시 받는 쪽보다 나쁩니다.
 *
 * ── `githubAnalysis` 가 여섯 번째입니다(#198) ─────────────────────────────
 * `#198` 이 이 플래그로 항목을 거르기 시작하면서, 이 값 하나가 **모델이 보는
 * 목록과 서버가 받아 주는 id 집합을 같이** 정하게 됐습니다.
 *
 * 그런데 이것은 **데이터**입니다. `data/experience.json` 에서 플래그 하나를
 * 뒤집으면 코드는 한 줄도 안 바뀌니 `PROMPT_VERSION` 이 오를 이유가 없고,
 * 지문에 없으면 `catalogVersion` 도 안 오릅니다 — **경계 사이로 빠집니다.**
 * "코드 변경은 `PROMPT_VERSION` 이, 데이터 변경은 이 지문이 맡는다" 는 경계를
 * 세워 둔 이상, 이 필드는 여기 있어야 합니다.
 *
 * `false` 만 구분하면 됩니다(`-` / `+`). 판정 술어가 `!== false` 라, `true` 와
 * 플래그 없음은 같은 뜻입니다 — 지문도 같게 봐야 없는 차이를 만들지 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
function fingerprint(): string {
  const catalog = getExperienceCatalog();
  const lines = catalog.groups
    .flatMap((group) =>
      group.items.map((item) =>
        [
          group.appliesTo?.join(",") ?? "*",
          group.title,
          item.id,
          item.label,
          item.description ?? "",
          item.githubAnalysis === false ? "-" : "+",
        ].join("\t"),
      ),
    )
    .sort();
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}

/**
 * 버전마다 그때의 지문. **행을 추가하는 것이 갱신이고, 고치는 것은 아닙니다.**
 *
 * 전에는 지문 하나만 두고 "버전과 함께 보니까 그냥은 못 지나간다" 고 적었는데,
 * 리뷰에서 그게 사실이 아니라는 것이 드러났습니다 — 라벨을 바꾸고 실패 메시지의
 * 새 해시를 붙여 넣으면 버전이 4 인 채로 통과합니다. 한 `expect` 에 묶든 둘로
 * 쪼개든 사람이 할 수 있는 일에는 차이가 없습니다.
 *
 * 표로 두면 버전을 안 올리고 지나가려면 **기존 행을 덮어써야** 하고, 그것은
 * diff 에 `- 4: "eadb…"` / `+ 4: "…"` 로 드러나 리뷰가 잡습니다. 정상 갱신
 * (행 추가)과 우회(행 수정)가 눈으로 구분됩니다.
 */
const HASHES: Record<number, string> = {
  /* 이 행은 한 번 다시 계산됐습니다 — `githubAnalysis` 를 지문에 더하면서
     `eadbc440…` 에서 바뀌었습니다(#198). 카탈로그 내용은 한 글자도 안
     바뀌었고, **재는 자가 넓어진 것**입니다. 위 주석이 말하는 우회와 모양이
     같으니 지문 함수의 diff 와 같이 보세요 — 아래 꼬리 주석에 그 예외를
     적어 뒀습니다. */
  4: "f24e233dcad74604d77c951421daa4cbe9e02f3bb2e632f32c8c361e97c4d7a8",
  /* 그룹 제목을 "○○ 영역에서 해본 것" · "직무와 상관없이 해본 것" 으로
     바꿨습니다(#314). id · 라벨 · 설명은 그대로입니다. */
  5: "37a3cedf5ecf1a31a2fffeee001a82e8f2e8af073aed2e9b6febe5e545aedabf",
};

describe("경험 카탈로그 버전", () => {
  it("내용이 바뀌면 version 도 올라 있다", () => {
    const { version } = getExperienceCatalog();

    /* 전에는 `{ version, hash }` 를 통째로 비교했는데, 기대값 쪽 `version` 이
       받은 값과 **같은 변수**라 그 자리는 아무것도 안 봤습니다. 검사는 처음부터
       `HASHES[version]` 조회가 다 하고 있었습니다. "묶어서 보면 못 지나간다" 는
       줄을 방금 걷어낸 참이라, 검사처럼 보이지만 검사가 아닌 줄을 하나 더 남겨
       두지 않습니다(#197 리뷰).

       지문을 먼저 계산해 **실패 메시지에 실어 보냅니다.** 쪼개 놓고 보니
       버전을 올린 직후(행이 아직 없는 때)에는 `toBeDefined` 에서 먼저 터져
       새 해시가 안 찍혔습니다 — 아래 꼬리 주석이 적어 둔 갱신 절차의 2번이
       그 값을 쓰라고 하는데 말입니다. */
    const actual = fingerprint();

    expect(
      HASHES[version],
      `HASHES 에 version ${version} 행이 없습니다. 새 행: ${version}: "${actual}"`,
    ).toBeDefined();
    expect(actual).toBe(HASHES[version]);
  });

  it("버전마다 지문이 다르다", () => {
    // 같은 해시가 두 버전에 적혀 있으면 둘 중 하나는 잘못 옮겨 적은 것입니다.
    const hashes = Object.values(HASHES);
    expect(new Set(hashes).size).toBe(hashes.length);
  });
});

/*
 * 이 자가 깨졌다면 — data/experience.json 에서 프롬프트에 실리는 값을 바꾼
 * 것입니다(id · label · description · 그룹 제목 · appliesTo · githubAnalysis).
 *
 *   1. data/experience.json 의 `version` 을 1 올립니다.
 *   2. 위 HASHES 에 **새 행을 추가**합니다. 기존 행은 건드리지 않습니다.
 *      (실패 메시지의 received 쪽에 새 해시가 찍혀 있습니다)
 *
 * 예외가 하나 있습니다 — 지문 함수(`fingerprint()`)를 고치면 저장된 행이
 * **전부** 무효가 되어 다시 계산해야 합니다. 그때는 행 수정이 정상입니다.
 * 우회와 모양이 같으니, 함수 diff 와 같이 보세요.
 *
 * 버전을 올리면 사용자가 저장해 둔 경험 입력이 버려집니다. 그것이 맞습니다 —
 * 뜻이 바뀐 항목을 옛 선택으로 들고 있는 것보다 낫습니다.
 */
