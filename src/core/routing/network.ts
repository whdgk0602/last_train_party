import type { ServiceDay } from "../service-day/service-day.ts";
import { makeTransferLookup, type TransferTime } from "../timetable/transfers.ts";
import type { Dataset } from "../timetable/types.ts";

/** 하루치 시간표를 탐색하기 좋은 모양으로 바꾼 것. 연결은 출발 시각순이다. */
export interface Network {
  dataset: Dataset;
  day: ServiceDay;
  size: number;
  trip: Int32Array; from: Int32Array; to: Int32Array; dep: Int32Array; arr: Int32Array;
  /** 각 연결이 열차의 몇 번째 정차에서 출발하는지 */
  seq: Int32Array;
  /** 그날 열차가 서는 승강장만 */
  stopsOf: Map<string, number[]>;
  /** 이 승강장에서 타려는 사람이 올 수 있는 승강장과 필요한 시간 */
  into: { stop: number; sec: number }[][];
  transfer(from: number, to: number): TransferTime;
}

export function buildNetwork(dataset: Dataset, day: ServiceDay): Network {
  const list: number[][] = [];
  const served = new Set<number>();
  dataset.trips.forEach((t, ti) => {
    if (t.day !== day) return;
    t.stops.forEach(([s], i) => {
      served.add(s);
      const next = t.stops[i + 1];
      if (next) list.push([ti, s, next[0], t.stops[i][2], next[1], i]);
    });
  });
  list.sort((a, b) => a[3] - b[3] || a[4] - b[4]);
  const column = (i: number) => Int32Array.from(list, (c) => c[i]);

  const stopsOf = new Map<string, number[]>();
  for (const s of served) {
    const { station } = dataset.stops[s];
    stopsOf.set(station, [...(stopsOf.get(station) ?? []), s]);
  }
  const lookup = makeTransferLookup(dataset.transfers);
  const transfer = (a: number, b: number) => lookup(dataset.stops[a], dataset.stops[b]);
  const into = dataset.stops.map((stop, b) =>
    served.has(b) ? stopsOf.get(stop.station)!.map((a) => ({ stop: a, sec: transfer(a, b).appliedSec })) : []);
  return { dataset, day, size: list.length, trip: column(0), from: column(1), to: column(2), dep: column(3), arr: column(4), seq: column(5), stopsOf, into, transfer };
}
