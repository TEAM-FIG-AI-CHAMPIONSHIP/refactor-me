import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * 체크 표시가 쓰는 색이 바탕 위에서 보이는지 지킵니다.
 *
 * 비텍스트 UI 요소는 WCAG 1.4.11 에 따라 3:1 이상이어야 합니다. 토큰은
 * `globals.css` 에 라이트 1벌, 다크 2벌(시스템 다크 · 직접 고른 다크)이
 * 같은 순서로 적혀 있어서 n 번째끼리 짝을 짓습니다.
 */
const css = readFileSync(
  fileURLToPath(new URL("../app/globals.css", import.meta.url)),
  "utf8",
);

function tokens(name: string): string[] {
  const re = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`, "g");
  return [...css.matchAll(re)].map((m) => m[1]);
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const surface = tokens("surface");
const THEMES = ["라이트", "시스템 다크", "다크"];

describe("체크 표시 대비", () => {
  it("테마 세 벌이 모두 읽힌다", () => {
    expect(surface).toHaveLength(3);
    expect(tokens("ink-soft")).toHaveLength(3);
    expect(tokens("accent")).toHaveLength(3);
    expect(tokens("accent-on")).toHaveLength(3);
  });

  THEMES.forEach((theme, i) => {
    it(`${theme}: 안 고른 테두리가 바탕 대비 3:1 이상`, () => {
      expect(contrast(tokens("ink-soft")[i], surface[i])).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: 고른 채움이 바탕 대비 3:1 이상`, () => {
      expect(contrast(tokens("accent")[i], surface[i])).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: 체크 아이콘이 채움 대비 3:1 이상`, () => {
      expect(contrast(tokens("accent-on")[i], tokens("accent")[i])).toBeGreaterThanOrEqual(3);
    });
  });
});
