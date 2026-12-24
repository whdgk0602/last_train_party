import { expect, test } from "vitest";
import { lineColor, lineText } from "../src/components/line-colors.ts";

const LINES = ["1호선", "2호선", "3호선", "4호선", "5호선", "6호선", "7호선", "8호선", "9호선", "신분당선", "수인분당선", "공항철도", "인천1호선", "인천2호선"];
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test.each(LINES)("%s 이름표는 글자가 4.5:1 넘게 읽힌다", (line) => {
  expect(contrast(lineColor(line)!, lineText(line))).toBeGreaterThanOrEqual(4.5);
});
test("모르는 노선은 색을 지어내지 않는다", () => expect(lineColor("경의중앙선")).toBeUndefined());
