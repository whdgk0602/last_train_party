import { expect, test } from "vitest";
import { planFor } from "../src/server/plan.ts";

test("실제 시간표로 강남→모란 화면 자료를 만든다", () => {
  const r = planFor({ origin: "강남", home: "모란", date: "2026-12-23" });
  if ("error" in r || r.status !== "ok") throw new Error(JSON.stringify(r));
  expect(r.dataDate).toBe("2026-12-23");
  expect(r.journey.legs).toEqual([
    expect.objectContaining({ line: "2호선", from: "강남", to: "잠실", dep: 87000 }), expect.objectContaining({ line: "8호선", headsign: "모란", from: "잠실", to: "모란", arr: 89970 }),
  ]);
  expect(r.journey.transfers).toEqual([{ appliedSec: 266, estimated: false, slackSec: 554 }]);
  expect(r.earlier?.legs[0].dep).toBe(86340);
});
test.each([[null], [{}], [{ origin: "강남", home: "모란", date: "2026-13-01" }], [{ origin: "강남", home: "없는역", date: "2026-12-23" }], [{ origin: "강남", home: 3, date: "2026-12-23" }]])("잘못된 요청 %j는 거절한다", (body) => {
  expect(planFor(body)).toEqual({ error: expect.any(String) });
});
