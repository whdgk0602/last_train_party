import { expect, test } from "vitest";
import { createPlanner } from "../src/core/routing/last-train.ts";
import { createChecker } from "../scripts/verify/checker.ts";
import { build } from "./helpers.ts";

const data = build([
  { line: "빨강", id: "R0", path: "가 22:30, 나 22:35, 바 22:40" }, { line: "빨강", id: "R1", path: "가 23:00, 나 23:05, 바 23:10" },
  { line: "파랑", id: "B0", path: "나 22:50, 다 22:55" }, { line: "파랑", id: "B1", path: "나 23:20, 다 23:25" },
], [{ station: "나", from: "빨강", to: "파랑", sec: 100 }]);
const check = createChecker(data, "weekday");
const good = () => { const r = createPlanner(data)("가", "다", "2026-12-23"); if (r.status !== "ok") throw new Error(); return structuredClone(r); };

test("맞는 결과는 통과한다", () => expect(check("가", "다", good())).toEqual([]));
test.each<[string, (r: ReturnType<typeof good>) => void]>([
  ["시간표에 없는 출발 시각", (r) => { r.journey.legs[0].departureSec += 60; }],
  ["시간표에 없는 도착 시각", (r) => { r.journey.legs[1].arrivalSec -= 60; }],
  ["없는 열차", (r) => { r.journey.legs[0].tripId = "X"; }],
  ["출발역이 다름", (r) => { r.journey.legs.shift(); r.journey.transfers = []; }],
  ["집까지 가지 않음", (r) => { r.journey.legs.pop(); r.journey.transfers = []; }],
  ["환승 시간이 모자람", (r) => { r.journey.legs[1] = structuredClone(r.earlierJourney!.legs[1]); }],
  ["적용한 환승 시간이 다름", (r) => { r.journey.transfers[0].appliedSec = 60; }],
  ["여유 시간이 다름", (r) => { r.journey.minTransferSlackSec! += 1; }],
  ["이른 경로가 막차와 같은 열차로 끝남", (r) => { r.earlierJourney = structuredClone(r.journey); }],
  ["더 늦은 경로가 있는데 이른 경로를 막차라고 함", (r) => { r.journey = r.earlierJourney!; delete r.earlierJourney; }],
])("%s: 잡아낸다", (_, spoil) => { const r = good(); spoil(r); expect(check("가", "다", r)).not.toEqual([]); });
test("갈 수 있는데 경로가 없다고 하면 잡아낸다", () => {
  expect(check("가", "다", { status: "unavailable", reason: "no_route", serviceDate: "", datasetVersion: "", warnings: [] })).not.toEqual([]);
  expect(check("다", "가", { status: "unavailable", reason: "no_route", serviceDate: "", datasetVersion: "", warnings: [] })).toEqual([]);
});
