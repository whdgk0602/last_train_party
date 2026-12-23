import { expect, test } from "vitest";
import { makeTransferLookup } from "../src/core/timetable/transfers.ts";
import type { Stop } from "../src/core/timetable/types.ts";

const s = (line: string, station: string): Stop => ({ id: line + station, line, station, name: station });
const lookup = makeTransferLookup([{ station: "잠실", from: "2호선", to: "8호선", sec: 158 }]);

test("공식 시간의 1.3배에 1분을 더하고 올림한다", () => {
  expect(lookup(s("2호선", "잠실"), s("8호선", "잠실"))).toEqual({ officialSec: 158, appliedSec: 266, estimated: false });
});
test("반대 방향만 있으면 그 값을 추정으로 쓴다", () => {
  expect(lookup(s("8호선", "잠실"), s("2호선", "잠실"))).toEqual({ officialSec: 158, appliedSec: 266, estimated: true });
});
test("자료가 없으면 8분 추정이다", () => {
  expect(lookup(s("7호선", "석남"), s("인천2호선", "석남"))).toEqual({ appliedSec: 480, estimated: true });
});
test("같은 노선은 최소 2분이다", () => {
  expect(lookup(s("2호선", "잠실"), s("2호선", "잠실"))).toEqual({ appliedSec: 120, estimated: false });
});
