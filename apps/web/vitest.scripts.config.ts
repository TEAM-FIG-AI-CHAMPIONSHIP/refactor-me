import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * 테스트가 아니라 **손으로 돌리는 자**들의 설정입니다.
 *
 * `vitest.config.ts` 는 `src/**\/*.test.ts` 만 봅니다. 여기 걸리는 것들은
 * 네트워크를 타거나 `data/work/` 에 파일을 쓰기 때문에 `npm test` 에
 * 섞이면 안 됩니다 — 테스트가 GitHub 사정으로 빨개지고, 테스트를 돌렸을
 * 뿐인데 파일이 생깁니다.
 *
 * 그래서 이름을 `.script.ts` 로 갈라 두고 이 설정으로만 부릅니다.
 * vitest 를 쓰는 것은 `@/` 별칭을 해석해 줄 무언가가 필요한데 저장소에
 * 이미 있는 것이 이것이기 때문입니다.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./src/test/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.script.ts"],
    /* 한 번에 하나씩 돕니다. 표를 찍는 자라 출력이 섞이면 못 읽습니다. */
    fileParallelism: false,
  },
});
