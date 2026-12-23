// 독립 경로 검사기. 엔진(src/core/routing)과 환승 계산(transfers.ts)을 가져다 쓰지 않고 시간표만 보고 판단한다.
// 타입만 가져오므로 실행되는 엔진 코드는 없다.
import type { Journey, LastTrainResult } from "../../src/core/routing/last-train.ts";
import type { Dataset, Trip } from "../../src/core/timetable/types.ts";

export function createChecker(data: Dataset, day: "weekday" | "weekend") {
  const trips = new Map<string, Trip>(data.trips.filter((t) => t.day === day).map((t) => [t.id, t]));
  const stopById = new Map(data.stops.map((s) => [s.id, s]));

  const official = (station: string, a: string, b: string) => data.transfers.find((t) => t.station === station && t.from === a && t.to === b)?.sec;
  const cache = new Map<string, number>();
  function walk(fromId: string, toId: string): number {
    const key = `${fromId}>${toId}`;
    let sec = cache.get(key);
    if (sec === undefined) {
      const a = stopById.get(fromId)!, b = stopById.get(toId)!;
      const base = official(a.station, a.line, b.line) ?? official(a.station, b.line, a.line);
      sec = a.line === b.line ? 120 : base === undefined ? 480 : Math.ceil(Number((base * 1.3 + 60).toFixed(3)));
      cache.set(key, sec);
    }
    return sec;
  }

  function checkJourney(j: Journey, origin: string, home: string): string[] {
    const bad: string[] = [];
    if (!j.legs.length) return ["구간 없음"];
    if (stopById.get(j.legs[0].fromStopId)?.station !== origin) bad.push("출발역이 다름");
    if (stopById.get(j.legs.at(-1)!.toStopId)?.station !== home) bad.push("도착역이 다름");
    for (const l of j.legs) {
      const t = trips.get(l.tripId);
      const from = t?.stops.findIndex((s) => data.stops[s[0]].id === l.fromStopId && s[2] === l.departureSec) ?? -1;
      const to = t?.stops.findIndex((s, i) => i > from && data.stops[s[0]].id === l.toStopId && s[1] === l.arrivalSec) ?? -1;
      if (!t || from < 0 || to < 0) bad.push(`시간표에 없는 구간 ${l.tripId}`);
      else if (t.line !== l.lineId) bad.push("노선이 다름");
    }
    if (j.transfers.length !== j.legs.length - 1) bad.push("환승 수가 다름");
    let slack = Infinity;
    for (let i = 1; i < j.legs.length; i++) {
      const a = j.legs[i - 1], b = j.legs[i];
      if (stopById.get(a.toStopId)?.station !== stopById.get(b.fromStopId)?.station) { bad.push("환승역이 다름"); continue; }
      const need = walk(a.toStopId, b.fromStopId), left = b.departureSec - a.arrivalSec - need;
      if (left < 0) bad.push(`환승 시간 부족 ${left}초`);
      if (j.transfers[i - 1]?.appliedSec !== need) bad.push("적용한 환승 시간이 다름");
      slack = Math.min(slack, left);
    }
    if ((j.minTransferSlackSec ?? Infinity) !== slack) bad.push("환승 여유가 다름");
    return bad;
  }

  // 정방향 확인: 이 시각 이후에 출발해서 집에 갈 수 있는지. 엔진은 거꾸로 찾으므로 방식이 다르다.
  const hops = [...trips.values()].flatMap((t) => t.stops.slice(1).map((s, i) => ({ trip: t.id, from: t.stops[i][0], to: s[0], dep: t.stops[i][2], arr: s[1] }))).sort((a, b) => a.dep - b.dep);
  const near = data.stops.map((s) => data.stops.flatMap((o, i) => (o.station === s.station ? [i] : [])));
  const pairWalk = data.stops.map((s, b) => near[b].map((a) => ({ a, sec: walk(data.stops[a].id, s.id) })));
  function reachableAfter(origin: string, time: number): Set<string> {
    let lo = 0, hi = hops.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (hops[m].dep < time) lo = m + 1; else hi = m; }
    const arrived = new Map<number, number>(), on = new Set<string>(), out = new Set<string>();
    for (let i = lo; i < hops.length; i++) {
      const h = hops[i];
      if (!on.has(h.trip)) {
        if (data.stops[h.from].station !== origin && !pairWalk[h.from].some(({ a, sec }) => (arrived.get(a) ?? Infinity) + sec <= h.dep)) continue;
        on.add(h.trip);
      }
      if (h.arr < (arrived.get(h.to) ?? Infinity)) arrived.set(h.to, h.arr);
      out.add(data.stops[h.to].station);
    }
    return out;
  }
  const memo = new Map<string, Set<string>>();
  function reachable(origin: string, time: number) {
    const key = `${origin}@${time}`;
    return memo.get(key) ?? memo.set(key, reachableAfter(origin, time)).get(key)!;
  }

  return (origin: string, home: string, r: LastTrainResult): string[] => {
    if (r.status === "unavailable") return r.reason === "no_route" && reachable(origin, 0).has(home) ? ["갈 수 있는데 경로가 없다고 함"] : [];
    const bad = checkJourney(r.journey, origin, home);
    const main = r.journey.legs, first = main[0], last = main.at(-1)!;
    if (reachable(origin, first.departureSec + 1).has(home)) bad.push("더 늦게 출발해도 갈 수 있음");
    if (r.earlierJourney) {
      const e = r.earlierJourney.legs;
      bad.push(...checkJourney(r.earlierJourney, origin, home).map((b) => `이른 경로: ${b}`));
      if (e[0].departureSec >= first.departureSec || e.at(-1)!.arrivalSec >= last.arrivalSec || e.at(-1)!.tripId === last.tripId) bad.push("이른 경로가 대안이 아님");
    }
    return bad;
  };
}
