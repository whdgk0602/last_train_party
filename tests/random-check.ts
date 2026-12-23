import { expect } from "vitest";
import { createPlanner } from "../src/core/routing/last-train.ts";
import { makeTransferLookup } from "../src/core/timetable/transfers.ts";
import type { Dataset, StopTime } from "../src/core/timetable/types.ts";
import { allPaths, better, type Path } from "./brute-force.ts";

function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
function randomDataset(seed: number): Dataset {
  const r = rng(seed), int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const stations = [..."가나다라마바"].slice(0, int(4, 6)), lines = ["빨강", "파랑", "초록"].slice(0, int(1, 3));
  const stops = lines.flatMap((line) => stations.map((station) => ({ id: line + station, line, name: station, station })));
  const trips = Array.from({ length: int(5, 9) }, (_, n) => {
    const l = int(0, lines.length - 1), times: StopTime[] = [];
    let t = 82_800 + int(0, 60) * 60, prev = -1;
    for (let k = int(2, 6); k > 0; k--) { // 같은 역에 다시 서는 순환도 생긴다
      let s = int(0, stations.length - 1); if (s === prev) s = (s + 1) % stations.length;
      prev = s; const arr = t + int(1, 4) * 60; t = arr + int(0, 1) * 30; times.push([l * stations.length + s, arr, t]);
    }
    return { id: `T${n}`, line: lines[l], day: "weekday" as const, stops: times, parts: [{ from: 0, trainNo: `T${n}`, dest: "" }] };
  });
  const transfers = lines.flatMap((from) => lines.filter((to) => to !== from).flatMap((to) => stations.filter(() => r() < 0.7).map((station) => ({ station, from, to, sec: int(0, 3) * 60 }))));
  return { version: `random-${seed}`, stops, trips, transfers };
}
const key = (p?: Path) => p && [p.dep, p.transfers, p.slack, p.arr];

export function checkBatch(batch: number) {
  let routes = 0, transfers = 0, earlier = 0;
  for (let seed = batch * 250; seed < (batch + 1) * 250; seed++) {
    const d = randomDataset(seed), lookup = makeTransferLookup(d.transfers), plan = createPlanner(d);
    const served = [...new Set(d.trips.flatMap((t) => t.stops.map((s) => d.stops[s[0]].station)))];
    for (const a of served) for (const b of served) {
      if (a === b) continue;
      const paths = allPaths(d, "weekday", a, b, (x, y) => lookup(x, y).appliedSec).sort(better);
      const got = plan(a, b, "2026-12-23"), where = `seed ${seed} ${a}→${b}`;
      const toPath = (j: Extract<typeof got, { status: "ok" }>["journey"]): Path => ({ dep: j.legs[0].departureSec, arr: j.legs.at(-1)!.arrivalSec, transfers: j.transfers.length, slack: j.minTransferSlackSec ?? Infinity, finalTrip: j.legs.at(-1)!.tripId });
      if (got.status !== "ok") { expect(paths, where).toEqual([]); continue; }
      const main = toPath(got.journey);
      expect(key(main), where).toEqual(key(paths[0]));
      const alt = paths.find((p) => p.dep < main.dep && p.arr < main.arr && p.finalTrip !== main.finalTrip);
      expect(key(got.earlierJourney && toPath(got.earlierJourney)), `${where} 이른 경로`).toEqual(key(alt));
      routes++; if (main.transfers) transfers++; if (alt) earlier++;
    }
  }
  // 시험이 비어 있지 않은지 확인한다.
  expect(routes).toBeGreaterThan(1000); expect(transfers).toBeGreaterThan(200); expect(earlier).toBeGreaterThan(200);
}
