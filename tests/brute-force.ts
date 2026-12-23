// 테스트용 정답기. 모든 경로를 하나씩 끝까지 따라간다. 엔진 코드를 쓰지 않는다.
import type { Dataset, Stop } from "../src/core/timetable/types.ts";
import type { ServiceDay } from "../src/core/service-day/service-day.ts";

export interface Path { dep: number; arr: number; transfers: number; slack: number; finalTrip: string }

export function allPaths(d: Dataset, day: ServiceDay, origin: string, home: string, transferSec: (a: Stop, b: Stop) => number): Path[] {
  const trips = d.trips.filter((t) => t.day === day);
  const out: Path[] = [];
  const ride = (t: (typeof trips)[number], from: number, dep: number, transfers: number, slack: number) => {
    for (let j = from + 1; j < t.stops.length; j++) {
      const [s, arr] = t.stops[j];
      if (d.stops[s].station === home) out.push({ dep, arr, transfers, slack, finalTrip: t.id });
      for (const n of trips) for (let i = 0; i < n.stops.length - 1; i++) {
        const [b, , nextDep] = n.stops[i];
        if (d.stops[b].station !== d.stops[s].station) continue;
        const left = nextDep - arr - transferSec(d.stops[s], d.stops[b]);
        if (left >= 0) ride(n, i, dep, transfers + 1, Math.min(slack, left));
      }
    }
  };
  for (const t of trips) for (let i = 0; i < t.stops.length - 1; i++)
    if (d.stops[t.stops[i][0]].station === origin) ride(t, i, t.stops[i][2], 0, Infinity);
  return out;
}

export const better = (a: Path, b: Path) => b.dep - a.dep || a.transfers - b.transfers || (a.slack === b.slack ? 0 : b.slack - a.slack) || a.arr - b.arr;
