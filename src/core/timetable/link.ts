/** 한 역에서 한 열차의 시각. 시발역과 서지 않고 지나가는 역은 arr가, 종착역은 dep가 없다. */
export interface Call { stop: string; arr?: number; dep?: number; dest: string }
/** "역|다음 역" → 그 구간에서 관찰된 이동 시간(초)과 횟수 */
export type RunTimes = Map<string, Map<number, number>>;

export function runTimes(trains: Call[][]): RunTimes {
  const known: RunTimes = new Map();
  for (const t of trains) for (let i = 1; i < t.length; i++) {
    const sec = (t[i].arr ?? NaN) - (t[i - 1].dep ?? NaN), key = `${t[i - 1].stop}|${t[i].stop}`;
    if (!(sec > 0)) continue;
    const m = known.get(key) ?? new Map<number, number>();
    known.set(key, m.set(sec, (m.get(sec) ?? 0) + 1));
  }
  return known;
}

/** 역 사이 이동 시간이 아는 값에서 이만큼 넘게 다르면 같은 열차로 보지 않는다. */
const TOLERANCE_SEC = 90;
/** 서지 않고 지나가는 역의 앞뒤 구간은 아는 시간보다 이만큼까지 빠를 수 있다. */
const passingFaster = (known: number) => Math.max(180, known * 0.4);

/**
 * 열차 번호가 없는 역별 시각표에서 같은 열차를 잇는다.
 * 출발마다 다음 역 도착을 하나씩 짝짓되, 먼저 가장 많이 짝짓고 그중 이동 시간의 차이가 가장 작은 조합을 고른다.
 * inOrder를 주면 종착역 쪽으로 가는 구간만 잇는다.
 */
export function linkTrains(calls: Call[], known: RunTimes, inOrder: (from: string, to: string, dest: string) => boolean = () => true): { trains: Call[][]; loose: number; ambiguous: number } {
  const from = calls.map((_, i) => i).filter((i) => calls[i].dep !== undefined);
  // 시발역에는 이어질 앞 열차가 남지 않으므로, 도착이 없는 행도 후보에 넣고 짝짓기에 맡긴다.
  const to = calls.map((_, i) => i), reach = (c: Call) => (c.arr ?? c.dep)!;
  const nextStops = new Map<string, { stop: string; times: number[] }[]>();
  for (const [key, m] of known) { const [a, b] = key.split("|"); nextStops.set(a, [...(nextStops.get(a) ?? []), { stop: b, times: [...m.keys()] }]); }
  const arrivals = new Map<string, number[]>();
  for (const i of to) { const k = `${calls[i].stop}|${calls[i].dest}`; arrivals.set(k, [...(arrivals.get(k) ?? []), i]); }

  const edges = new Map<number, { to: number; cost: number }[]>(), back = new Map<number, number[]>();
  for (const i of from) {
    const list: { to: number; cost: number }[] = [];
    for (const { stop, times } of nextStops.get(calls[i].stop) ?? []) if (inOrder(calls[i].stop, stop, calls[i].dest)) for (const j of arrivals.get(`${stop}|${calls[i].dest}`) ?? []) {
      const sec = reach(calls[j]) - calls[i].dep!;
      if (sec <= 0) continue;
      const cost = Math.min(...times.map((t) => Math.abs(t - sec)));
      const fast = Math.min(...times), faster = sec < fast && (calls[i].arr === undefined || calls[j].arr === undefined);
      if (cost <= (faster ? passingFaster(fast) : TOLERANCE_SEC)) { list.push({ to: j, cost }); back.set(j, [...(back.get(j) ?? []), i]); }
    }
    edges.set(i, list);
  }

  const next = new Map<number, number>(), hasPrev = new Set<number>(), seen = new Set<number>();
  let ambiguous = 0;
  for (const start of from) {
    if (seen.has(start)) continue;
    const left = [start], right = new Set<number>();
    seen.add(start);
    for (let q = 0; q < left.length; q++) for (const e of edges.get(left[q])!) {
      if (right.has(e.to)) continue;
      right.add(e.to);
      for (const i of back.get(e.to)!) if (!seen.has(i)) { seen.add(i); left.push(i); }
    }
    const { pairs, ties } = assign(left, [...right], edges);
    ambiguous += ties;
    for (const [i, j] of pairs) { next.set(i, j); hasPrev.add(j); }
  }

  const trains: Call[][] = [];
  calls.forEach((_, i) => {
    if (hasPrev.has(i)) return;
    const t: Call[] = [];
    for (let k: number | undefined = i; k !== undefined; k = next.get(k)) t.push(calls[k]);
    trains.push(t);
  });
  const loose = from.filter((i) => !next.has(i)).length + to.filter((j) => calls[j].arr !== undefined && !hasPrev.has(j)).length;
  return { trains, loose, ambiguous };
}

/** 최소 비용 이분 매칭(헝가리안). 짝이 없는 쪽에는 큰 비용의 빈 자리를 준다. */
function assign(left: number[], right: number[], edges: Map<number, { to: number; cost: number }[]>) {
  const NONE = 1e6, n = left.length, m = right.length + n, col = new Map(right.map((r, k) => [r, k]));
  const cost = left.map((l) => { const row = new Float64Array(m).fill(1e9); for (const e of edges.get(l)!) row[col.get(e.to)!] = e.cost; row.fill(NONE, right.length); return row; });
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), match = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    match[0] = i;
    const min = new Float64Array(m + 1).fill(Infinity), used = new Uint8Array(m + 1);
    let j0 = 0;
    do {
      used[j0] = 1;
      const i0 = match[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < min[j]) { min[j] = cur; way[j] = j0; }
        if (min[j] < delta) { delta = min[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[match[j]] += delta; v[j] -= delta; } else min[j] -= delta;
      j0 = j1;
    } while (match[j0] !== 0);
    do { const j1 = way[j0]; match[j0] = match[j1]; j0 = j1; } while (j0);
  }
  const pairs: [number, number][] = [];
  const of = new Map<number, number>();
  for (let j = 1; j <= right.length; j++) if (match[j]) { pairs.push([left[match[j] - 1], right[j - 1]]); of.set(match[j] - 1, j - 1); }
  // 두 열차를 서로 바꿔 이어도 비용이 같으면 어느 쪽이 맞는지 알 수 없다.
  let ties = 0;
  const list = [...of];
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const [i, x] = list[a], [k, y] = list[b];
    if (cost[i][y] + cost[k][x] <= cost[i][x] + cost[k][y]) ties++;
  }
  return { pairs, ties };
}
