import { describe, expect, it } from "vitest";
import { plainStatement } from "./statement";

/* 카드 여덟 장이 `~했습니다.` 와 `~했다` 로 섞여 나왔습니다. 화면에서 한
   말투로 맞추는지 봅니다. */
describe("plainStatement", () => {
  it("`~했습니다.` 를 `~했다` 로 바꾼다", () => {
    expect(plainStatement("다국어 라우팅을 설계하고 구현했습니다.")).toBe(
      "다국어 라우팅을 설계하고 구현했다",
    );
  });

  it("이미 `~했다` 면 그대로 둔다", () => {
    expect(plainStatement("반복되는 UI 패턴을 분리하여 설계했다")).toBe(
      "반복되는 UI 패턴을 분리하여 설계했다",
    );
  });

  it("끝 마침표만 뗀다", () => {
    expect(plainStatement("화면 로직과 서버 통신을 분리했다.")).toBe(
      "화면 로직과 서버 통신을 분리했다",
    );
  });

  it("`있습니다` 같은 받침 뒤 `습니다` 도 맞춘다", () => {
    expect(plainStatement("테스트 코드가 있습니다.")).toBe(
      "테스트 코드가 있다",
    );
  });

  it("`합니다` · `됩니다` 는 `한다` · `된다` 로 바꾼다", () => {
    expect(plainStatement("설정을 환경별로 관리합니다.")).toBe(
      "설정을 환경별로 관리한다",
    );
    expect(plainStatement("빌드가 자동으로 배포됩니다")).toBe(
      "빌드가 자동으로 배포된다",
    );
  });

  it("`~했어요` 는 `~했다` 로 바꾼다", () => {
    expect(plainStatement("배포 스크립트를 작성했어요.")).toBe(
      "배포 스크립트를 작성했다",
    );
  });

  it("문장 가운데의 `습니다.` 는 건드리지 않는다", () => {
    expect(plainStatement("구현했습니다. 그리고 테스트했다")).toBe(
      "구현했습니다. 그리고 테스트했다",
    );
  });

  it("앞뒤 공백을 지운다", () => {
    expect(plainStatement("  설계했습니다.  ")).toBe("설계했다");
  });
});
