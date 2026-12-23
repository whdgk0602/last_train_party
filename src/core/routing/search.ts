import type { Network } from "./network.ts";

/** 한 편 이른 경로를 찾을 때만 쓰는 제한 */
export interface Limits { departBefore: number; arriveBefore: number; notFinalTrip: number }
/** 한 열차를 타는 구간. 값은 네트워크 연결의 위치다. */
export interface Ride { board: number; alight: number }

interface Label { arr: number; slack: number; ride: Ride; prev?: Label }
const NO_LIMITS: Limits = { departBefore: Infinity, arriveBefore: Infinity, notFinalTrip: -1 };

/**
 * 1단계: 목적지에서 거꾸로 훑어 가장 늦은 출발 시각과, 집에 갈 수 있는 연결만 구한다 (역방향 CSA).
 * 2단계: 그 연결만 앞으로 훑어 환승 횟수 → 환승 여유 → 도착 시각 순으로 하나를 고른다.
 */
export function findBest(net: Network, origin: string, home: string, limits: Limits = NO_LIMITS): Ride[] | undefined {
  const stopCount = net.dataset.stops.length, tripCount = net.dataset.trips.length;
  const flags = (station: string) => { const f = new Uint8Array(stopCount); for (const s of net.stopsOf.get(station) ?? []) f[s] = 1; return f; };
  const isOrigin = flags(origin), isHome = flags(home);
  const { departBefore, arriveBefore, notFinalTrip } = limits;
  const endsAtHome = (i: number) => isHome[net.to[i]] === 1 && net.arr[i] < arriveBefore && net.trip[i] !== notFinalTrip;

  // 이 승강장에 늦어도 이때까지 내리면 집에 갈 수 있다.
  const latestArrival = new Int32Array(stopCount).fill(-1);
  const tripReaches = new Uint8Array(tripCount);
  const useful: number[] = [];
  let best = -1;
  for (let i = net.size - 1; i >= 0 && net.dep[i] >= best; i--) {
    if (!tripReaches[net.trip[i]] && !endsAtHome(i) && net.arr[i] > latestArrival[net.to[i]]) continue;
    tripReaches[net.trip[i]] = 1;
    useful.push(i);
    const u = net.from[i], dep = net.dep[i];
    for (const { stop, sec } of net.into[u]) if (dep - sec > latestArrival[stop]) latestArrival[stop] = dep - sec;
    if (dep > best && dep < departBefore && isOrigin[u]) best = dep;
  }
  if (best < 0) return undefined;
  useful.reverse();

  let alighted: (Label[] | undefined)[] = [];
  for (let round = 1; ; round++) {
    const riding = new Array<{ slack: number; board: number; prev?: Label } | undefined>(tripCount);
    const next = new Array<Label[] | undefined>(stopCount);
    let moved = false;
    // 승강장마다 가장 일찍 탈 수 있는 시각과 가장 큰 여유. 볼 필요가 없는 연결을 빨리 건너뛴다.
    const ready = new Float64Array(stopCount).fill(Infinity), top = new Float64Array(stopCount);
    if (round > 1) net.into.forEach((ways, b) => {
      for (const { stop, sec } of ways) for (const l of alighted[stop] ?? []) {
        if (l.arr + sec < ready[b]) ready[b] = l.arr + sec;
        if (l.slack > top[b]) top[b] = l.slack;
      }
    });
    let final: Label | undefined;
    for (const i of useful) {
      const trip = net.trip[i], dep = net.dep[i], to = net.to[i], arr = net.arr[i];
      let on = riding[trip];
      if (round === 1) {
        if (!on && dep === best && isOrigin[net.from[i]]) on = riding[trip] = { slack: Infinity, board: i };
      } else if (dep >= ready[net.from[i]] && (!on || on.slack < top[net.from[i]])) {
        for (const { stop, sec } of net.into[net.from[i]]) {
          const labels = alighted[stop];
          if (!labels) continue;
          for (const l of labels) {
            const left = dep - l.arr - sec;
            if (left < 0) continue;
            const slack = left < l.slack ? left : l.slack;
            if (!on || slack > on.slack) on = riding[trip] = { slack, board: i, prev: l };
          }
        }
      }
      if (!on) continue;
      const label: Label = { arr, slack: on.slack, ride: { board: on.board, alight: i }, prev: on.prev };
      if (endsAtHome(i) && (!final || label.slack > final.slack || (label.slack === final.slack && arr < final.arr))) final = label;
      if (arr > latestArrival[to]) continue;
      const labels = next[to] ?? [];
      if (labels.some((l) => l.arr <= arr && l.slack >= label.slack)) continue;
      next[to] = [...labels.filter((l) => l.arr < arr || l.slack > label.slack), label];
      moved = true;
    }
    if (final) {
      const rides: Ride[] = [];
      for (let l: Label | undefined = final; l; l = l.prev) rides.unshift(l.ride);
      return rides;
    }
    if (!moved) throw new Error(`경로 복원 실패: ${origin}→${home}`);
    alighted = next;
  }
}
