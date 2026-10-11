import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * 체크 표시가 쓰는 색이 바탕 위에서 보이는지 지킵니다.
 *
 * 색은 토큰 이름을 여기 적지 않고 **`CheckMark` 가 실제로 쓰는 클래스**에서
 * 읽습니다. 토큰만 집어 비교하면 컴포넌트가 다른 색으로 돌아가도 통과합니다.
 *
 * 기준은 둘입니다.
 * - 안 고른 테두리는 **4.5:1** — 본문 글자와 같은 기준입니다. 비텍스트 기준
 *   (3:1)만 두면 이번에 바꾸기 전 색(`ink-muted`, 라이트 3.99:1)도 통과하는데,
 *   그 색이 "글자보다 가벼워 고르는 자리로 읽히지 않는다"(#253)였습니다.
 * - 고른 채움과 그 위 체크 아이콘은 WCAG 1.4.11 의 **3:1**.
 *
 * 토큰은 `globals.css` 에 라이트 1벌, 다크 2벌(시스템 다크 · 직접 고른 다크)이
 * 같은 순서로 적혀 있어서 n 번째끼리 짝을 짓습니다.
 */
const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

const css = read("../app/globals.css");
const checkMark = read("../components/ui/CheckMark.tsx");

/** `CheckMark` 의 클래스 문자열에서 색 이름 하나를 꺼냅니다. */
function classColor(pattern: RegExp): string {
  const match = checkMark.match(pattern);
  if (!match) throw new Error(`CheckMark 에서 ${pattern} 를 찾지 못했습니다`);
  return match[1];
}

/* 안 고른 쪽은 `bg-surface` 와 같은 문자열에, 고른 쪽은 `bg-accent` 와 같은
   문자열에 있습니다. */
const unpickedBorder = classColor(/"border-([a-z-]+) bg-surface\b/);
const pickedFill = classColor(/"border-accent bg-([a-z-]+) text-[a-z-]+"/);
const pickedIcon = classColor(/"border-accent bg-[a-z-]+ text-([a-z-]+)"/);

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
    for (const name of ["surface", unpickedBorder, pickedFill, pickedIcon]) {
      expect(tokens(name), name).toHaveLength(3);
    }
  });

  THEMES.forEach((theme, i) => {
    it(`${theme}: 안 고른 테두리가 바탕 대비 4.5:1 이상`, () => {
      expect(
        contrast(tokens(unpickedBorder)[i], surface[i]),
      ).toBeGreaterThanOrEqual(4.5);
    });
    it(`${theme}: 고른 채움이 바탕 대비 3:1 이상`, () => {
      expect(
        contrast(tokens(pickedFill)[i], surface[i]),
      ).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: 체크 아이콘이 채움 대비 3:1 이상`, () => {
      expect(
        contrast(tokens(pickedIcon)[i], tokens(pickedFill)[i]),
      ).toBeGreaterThanOrEqual(3);
    });
  });
});
