import assert from "node:assert/strict";
import { test } from "node:test";
import { latestVersion, planRelease } from "./plan-release.mjs";

const base = {
  bump: "minor",
  branch: "main",
  freeze: "",
  tags: ["v1.0.0", "v1.1.0"],
  contains: () => true,
};
const plan = (over) => planRelease({ ...base, ...over });

test("태그가 하나도 없으면 고른 자리와 상관없이 v1.0.0 이다", () => {
  for (const bump of ["major", "minor", "patch"]) {
    assert.deepEqual(plan({ bump, tags: [] }), {
      version: "v1.0.0",
      previous: null,
    });
  }
});

test("고른 자리만 올리고 뒷자리는 0 으로 돌린다", () => {
  const tags = ["v1.2.3"];
  assert.equal(plan({ tags, bump: "patch" }).version, "v1.2.4");
  assert.equal(plan({ tags, bump: "minor" }).version, "v1.3.0");
  assert.equal(plan({ tags, bump: "major" }).version, "v2.0.0");
});

test("버전 태그를 숫자로 견주고, 모양이 다른 태그는 세지 않는다", () => {
  assert.equal(latestVersion(["v1.9.0", "v1.10.0", "v1.2.0"]), "v1.10.0");
  assert.equal(latestVersion(["demo-day", "v2", "v1.0.0-rc1"]), null);
});

test("main 과 hotfix/ 밖에서는 올리지 않는다", () => {
  assert.throws(() => plan({ branch: "feat/anything" }), /main 이나 hotfix/);
});

test("고정한 동안 main 은 patch 여도 막는다", () => {
  const freeze = "인터뷰 1/6 ~ 1/15";
  for (const bump of ["major", "minor", "patch"]) {
    assert.throws(() => plan({ freeze, bump }), /고정한 기간/);
  }
});

test("고정한 동안 hotfix/ 의 patch 는 올린다", () => {
  assert.deepEqual(
    plan({ freeze: "인터뷰", branch: "hotfix/repo-form", bump: "patch" }),
    { version: "v1.1.1", previous: "v1.1.0" },
  );
});

test("빈칸만 든 고정 값은 고정하지 않은 것으로 본다", () => {
  assert.equal(plan({ freeze: "  " }).version, "v1.2.0");
});

test("hotfix/ 는 patch 만, 마지막 버전에서 갈라 나왔을 때만 올린다", () => {
  const branch = "hotfix/repo-form";
  assert.throws(() => plan({ branch, bump: "minor" }), /patch 만/);
  assert.throws(
    () => plan({ branch, bump: "patch", contains: () => false }),
    /v1\.1\.0 에서 갈라 나오지/,
  );
  assert.throws(() => plan({ branch, bump: "patch", tags: [] }), /첫 버전/);
});
