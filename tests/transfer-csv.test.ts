import { expect, test } from "vitest";
import { parseTransferCsv } from "../src/core/timetable/transfer-csv.ts";

const csv = (rows: string) => `연번,호선,환승역명,환승노선,환승거리,환승소요시간\r\n${rows}\r\n`;

test("분:초를 초로 읽고 노선 이름을 맞춘다", () => {
  expect(parseTransferCsv(csv("1,2,잠실,8호선,190,02:38"))).toEqual([{ station: "잠실", from: "2호선", to: "8호선", sec: 158 }]);
});
test("이름이 다른 같은 역은 하나로 묶는다", () => {
  expect(parseTransferCsv(csv("1,7,이수,4호선,171,02:23"))[0].station).toBe("총신대입구");
});
test("파일의 옛 노선 이름을 현재 이름으로 바꾼다", () => {
  expect(parseTransferCsv(csv("1,3,수서,국철,92,01:17\r\n2,6,석계,경원선,125,01:44")).map((t) => t.to)).toEqual(["수인분당선", "1호선"]);
});
test("모르는 형식은 거부한다", () => {
  expect(() => parseTransferCsv(csv("1,2,잠실,8호선,190,2분"))).toThrow();
  expect(() => parseTransferCsv("다른,머리글\r\n1,2\r\n")).toThrow();
});
