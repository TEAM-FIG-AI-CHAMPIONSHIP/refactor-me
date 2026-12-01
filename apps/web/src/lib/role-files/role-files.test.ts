import { describe, expect, it } from "vitest";
import { matchesRoleFile, roleFileRulesFor, type RoleFileRule } from "./index";

const RULES: RoleFileRule[] = [
  { experience: "라우터", folders: ["routes", "Controllers"], fileNames: [] },
  { experience: "예약 작업", folders: [], fileNames: ["scheduler"] },
];

describe("matchesRoleFile", () => {
  it("matches the folder directly above the file", () => {
    expect(matchesRoleFile("src/routes/user.ts", RULES)).toBe(true);
    expect(matchesRoleFile("api/controllers/OrderController.java", RULES)).toBe(
      true,
    );
  });

  it("ignores folders further up the path", () => {
    // 조상 폴더 이름은 그 파일이 무엇인지 말해 주지 않습니다.
    expect(matchesRoleFile("routes/v1/helpers/format.ts", RULES)).toBe(false);
  });

  it("requires the whole folder name, not a part of it", () => {
    expect(matchesRoleFile("src/subroutes/user.ts", RULES)).toBe(false);
  });

  it("matches a word inside the file name, without the extension", () => {
    expect(matchesRoleFile("app/ReportScheduler.kt", RULES)).toBe(true);
    expect(matchesRoleFile("app/report.scheduler", RULES)).toBe(false);
  });

  it("matches nothing when the list is empty", () => {
    expect(matchesRoleFile("src/routes/user.ts", [])).toBe(false);
  });
});

describe("roleFileRulesFor", () => {
  it("returns a list for every role and an empty one for unknown roles", () => {
    for (const roleId of ["backend", "frontend", "mobile", "data-ai"]) {
      expect(Array.isArray(roleFileRulesFor(roleId))).toBe(true);
    }
    expect(roleFileRulesFor("unknown")).toEqual([]);
    expect(roleFileRulesFor("constructor")).toEqual([]);
  });
});
