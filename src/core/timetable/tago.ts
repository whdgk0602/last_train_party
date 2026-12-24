import type { ServiceDay } from "../service-day/service-day.ts";
import { linkTrains, runTimes, type Call } from "./link.ts";
import type { Dataset, Trip } from "./types.ts";

/** TAGO 역별 시간표. times는 [도착, 출발, 종착역]이고 없는 시각은 "0"이나 공백이다. */
export interface TagoEntry { line: string; name: string; day: ServiceDay; times: [arr: string, dep: string, dest: string][] }
export interface LinkReport { trains: number; passing: number; loose: number; ambiguous: number; broken: number; renamed: Record<string, string> }

const RENAMED: Record<string, string> = {};
const plain = (name: string) => { const n = name.replace(/\(.*\)$/, "").trim(); return RENAMED[n] ?? n; };

/** "000000"은 자정이고 "0"은 시각이 없다는 뜻이다. 04시 전은 전날 운행일의 심야로 본다. */
function time(t: string): number | undefined {
  if (!/^\d{6}$/.test(t)) return undefined;
  const sec = Number(t.slice(0, 2)) * 3600 + Number(t.slice(2, 4)) * 60 + Number(t.slice(4));
  return sec < 4 * 3600 ? sec + 86_400 : sec;
}

/** 원본이 정차 시간을 잘못 적은 역의 출발 시각을 바로잡는다. */
export function correctDwell(entries: TagoEntry[], fix: { line: string; name: string; day: ServiceDay; dest: string; wrong: number; right: number }): TagoEntry[] {
  const write = (sec: number) => [Math.floor(sec / 3600) % 24, Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, "0")).join("");
  return entries.map((e) => (e.line !== fix.line || plain(e.name) !== fix.name || e.day !== fix.day ? e : { ...e, times: e.times.map(([arr, dep, dest]): TagoEntry["times"][number] => {
    const a = time(arr), d = time(dep);
    return dest === fix.dest && a !== undefined && d !== undefined && d - a === fix.wrong ? [arr, write(a + fix.right), dest] : [arr, dep, dest];
  }) }));
}

/** TAGO는 일부 종착역 이름을 다른 역으로 적는다. 그 이름의 열차가 언제나 다른 한 역에서 끝날 때만 그 역으로 바로잡는다. */
function realEnds(entries: TagoEntry[], renamed: Record<string, string>) {
  const ends = new Map<string, Set<string>>();
  for (const e of entries) for (const [arr, dep, dest] of e.times) if (time(arr) !== undefined && time(dep) === undefined) ends.set(plain(dest), (ends.get(plain(dest)) ?? new Set()).add(plain(e.name)));
  for (const [dest, at] of ends) if (at.size === 1 && !at.has(dest)) renamed[dest] = [...at][0];
  return (dest: string) => renamed[dest] ?? dest;
}

type Known = ReturnType<typeof runTimes>;
/** 역 a, b, c를 이 순서로 지나는 열차가 있는가 */
type InOrder = (a: string, b: string, c: string) => boolean;
const by = (calls: Call[]) => { const m = new Map<string, Call[]>(); for (const c of calls) { const k = `${c.stop}|${c.dest}`; const l = m.get(k); if (l) l.push(c); else m.set(k, [c]); } return m; };
const MAX_RUN_SEC = 15 * 60, MIN_SUPPORT = 5, MIN_SHARE = 0.6, STEADY_SEC = 45;

/** 아직 못 이은 행에서, 같은 종착역 열차가 늘 비슷한 시간 뒤에 서는 가장 가까운 역을 다음 역으로 배운다. */
function learn(trains: Call[][], known: Known, inOrder: InOrder): number {
  const out = by(trains.map((t) => t.at(-1)!).filter((c) => c.dep !== undefined)), into = by(trains.map((t) => t[0]).filter((c) => c.arr !== undefined));
  let learned = 0;
  for (const [k, deps] of out) {
    const [a, dest] = k.split("|");
    let best: { stop: string; middle: number; runs: number[] } | undefined;
    for (const [k2, arrs] of into) {
      const [b, dest2] = k2.split("|");
      if (dest2 !== dest || b === a || !inOrder(a, b, dest)) continue;
      const sorted = arrs.map((c) => c.arr!).sort((x, y) => x - y);
      const runs = deps.map((c) => (sorted.find((t) => t > c.dep!) ?? Infinity) - c.dep!).filter((r) => r <= MAX_RUN_SEC).sort((x, y) => x - y);
      const middle = runs[runs.length >> 1], steady = runs.filter((r) => Math.abs(r - middle) <= STEADY_SEC);
      if (steady.length >= MIN_SUPPORT && steady.length >= deps.length * MIN_SHARE && (!best || middle < best.middle)) best = { stop: b, middle, runs: steady };
    }
    if (!best) continue;
    const key = `${a}|${best.stop}`, m = known.get(key) ?? new Map<number, number>();
    for (const r of best.runs) if (!m.has(r)) { m.set(r, 1); learned++; }
    known.set(key, m);
  }
  return learned;
}

export function replaceLines(data: Dataset, entries: TagoEntry[]): { dataset: Dataset; report: Record<string, LinkReport> } {
  const lines = [...new Set(entries.map((e) => e.line))], report: Record<string, LinkReport> = {};
  const trips: Trip[] = data.trips.filter((t) => !lines.includes(t.line));
  for (const line of lines) {
    const index = new Map(data.stops.map((s, i) => [s, i] as const).filter(([s]) => s.line === line).map(([s, i]) => [s.name, i]));
    const stopOf = (name: string) => { const i = index.get(plain(name)); if (i === undefined) throw new Error(`${line}에 없는 역입니다: ${name}`); return String(i); };
    const old = data.trips.filter((t) => t.line === line);
    const known = runTimes(old.map((t) => t.stops.map(([stop, arr, dep]) => ({ stop: String(stop), arr, dep, dest: "" }))));
    // 한쪽 방향만 아는 구간이 있어 반대 방향도 같은 시간이 걸린다고 본다.
    for (const [key, m] of [...known]) { const back = key.split("|").reverse().join("|"); if (!known.has(back)) known.set(back, new Map(m)); }
    const orders = [...new Set(old.map((t) => t.stops.map((x) => x[0]).join()))].flatMap((o) => { const l = o.split(","); return [l, [...l].reverse()]; }).map((l) => new Map(l.map((x, i) => [x, i])));
    // 역을 건너뛰는 구간은 옛 자료를 쓰지 않는다. 지나가는 역의 행이 새 자료에 있을 수 있고, 없으면 아래에서 다시 배운다.
    for (const key of [...known.keys()]) { const [a, b] = key.split("|"); if (orders.some((o) => o.has(a) && o.has(b) && Math.abs(o.get(a)! - o.get(b)!) > 1)) known.delete(key); }
    const memo = new Map<string, boolean>();
    const inOrder: InOrder = (a, b, destName) => {
      const key = `${a}|${b}|${destName}`, hit = memo.get(key);
      if (hit !== undefined) return hit;
      const c = String(index.get(destName)), ok = orders.some((o) => o.has(a) && o.has(b) && o.has(c) && o.get(a)! < o.get(b)! && o.get(b)! <= o.get(c)!);
      memo.set(key, ok);
      return ok;
    };
    const r: LinkReport = (report[line] = { trains: 0, passing: 0, loose: 0, ambiguous: 0, broken: 0, renamed: {} });
    const mine = entries.filter((e) => e.line === line), destOf = realEnds(mine, r.renamed);
    for (const day of ["weekday", "weekend"] as const) {
      const seen = new Set<string>(), all: Call[] = [];
      for (const e of mine) if (e.day === day) for (const [a, d, dest] of e.times) {
        const call: Call = { stop: stopOf(e.name), arr: time(a), dep: time(d), dest: destOf(plain(dest)) }, key = Object.values(call).join();
        if ((call.arr === undefined && call.dep === undefined) || seen.has(key)) continue;
        seen.add(key);
        all.push(call);
      }
      let linked = linkTrains(all, known, inOrder);
      for (let n = 0; n < 5 && learn(linked.trains, known, inOrder); n++) linked = linkTrains(all, known, inOrder);
      r.loose += linked.loose; r.ambiguous += linked.ambiguous;
      const cut = by(linked.trains.map((t) => t.at(-1)!).filter((c) => c.dep !== undefined));
      // 끊긴 앞 열차가 이 역으로 오고 있었다면 여기가 시발역인지 지나가는 역인지 알 수 없다.
      const doubtful = (first: Call) => [...cut].some(([k, ends]) => { const [a, dest] = k.split("|"); return dest === first.dest && inOrder(a, first.stop, dest) && ends.some((c) => first.dep! > c.dep! && first.dep! - c.dep! <= MAX_RUN_SEC); });
      for (const t of linked.trains) {
        // 도착 시각 없이 중간에 이어진 역은 서지 않고 지나가는 역이다. 시발역인지 확실하지 않은 첫 역도 뺀다.
        const doubt = t[0].arr === undefined && doubtful(t[0]);
        const halts = t.filter((c, i) => c.arr !== undefined || (i === 0 && !doubt));
        const stops = halts.map((c): Trip["stops"][number] => [Number(c.stop), c.arr ?? c.dep!, c.dep ?? c.arr!]);
        const end = t.at(-1)!, wrongEnd = end.dep === undefined && data.stops[Number(end.stop)].name !== t[0].dest;
        // 앞뒤가 끊겼어도 이어진 구간의 시각은 사실이므로 그만큼만 쓴다. 이름과 다른 역에서 끝나면 믿지 않는다.
        if (t[0].arr !== undefined || doubt || end.dep !== undefined || wrongEnd) r.broken++;
        if (stops.length < 2 || wrongEnd || stops.some(([, a, d], i) => d < a || (i > 0 && a <= stops[i - 1][2]))) continue;
        r.trains++; r.passing += t.length - halts.length;
        trips.push({ id: `${line}|${day}|${data.stops[stops[0][0]].id}|${stops[0][2]}|${data.stops[stops.at(-1)![0]].id}|${stops.at(-1)![1]}`, line, day, stops, parts: [{ from: 0, trainNo: "", dest: t[0].dest }] });
      }
    }
  }
  trips.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { dataset: { ...data, trips }, report };
}
