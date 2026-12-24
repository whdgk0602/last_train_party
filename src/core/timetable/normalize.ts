import type { Dataset, OfficialTransfer, Stop, StopTime, Trip } from "./types.ts";
import type { ServiceDay } from "../service-day/service-day.ts";

/** 서울교통공사 열차시간표 API의 행 중 사용하는 필드 */
export interface RawRow {
  lineNm: string; wkndSe: string; upbdnbSe: string; trainno: string;
  stnCd: string | null; stnNm: string | null; trainArvlTm: string | null; trainDptreTm: string | null;
  etrnYn: string; dptreStnCd: string | null; arvlStnCd: string | null; lnkgTrainno: string | null; vldBgngDt: string;
}
export type DropReason = "single" | "order" | "gap" | "rare";
export interface Report { total: Record<string, number>; dropped: Record<string, Partial<Record<DropReason, number>>>; strayRows: number; joined: number }
export interface Normalized { dataset: Dataset; report: Report }

/** API의 노선 이름 → 서비스에서 쓰는 이름. 여기 없는 노선은 쓰지 않는다. */
const LINES: Record<string, string> = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`${n}호선`, `${n}호선`])),
  신분당선: "신분당선", 수인분당선: "수인분당선", 공항철도: "공항철도", 인천선: "인천1호선", 인천2호선: "인천2호선",
};
const DAYS: Record<string, ServiceDay> = { 평일: "weekday", 주말: "weekend" };
/** 원본에 남은 옛 이름 → 지금 이름 */
const RENAMED: Record<string, string> = { 서구청: "서해구청" };
/** 이름은 다르지만 환승할 수 있는 같은 역 */
const SAME_STATION: Record<string, string> = { 이수: "총신대입구" };
export const stationOf = (name: string) => SAME_STATION[name] ?? name;

const MAX_GAP_SEC = 15 * 60;
/** 이보다 오래 서 있으면 도착 시각이 잘못 적힌 것으로 본다. 출발 시각을 도착으로 써도 안내가 늦어지지 않는다. */
const MAX_DWELL_SEC = 20 * 60;
const MAX_JOIN_SEC = 2 * 60;
/** 번호만 바뀌고 승객이 계속 타고 가는 곳. 회차하는 종착역은 넣지 않는다. */
const isThrough = (line: string, stop: string, from: string, to: string) =>
  (line === "2호선" && stop === "0211" && from === to) || (line === "6호선" && stop === "2611" && from === "상행" && to === "하행");

/** 04시 전은 전날 운행일의 심야로 본다. */
export function parseTime(time: string | null): number | undefined {
  if (!time) return undefined;
  const m = /^(\d{2}):(\d{2}):(\d{2})$/.exec(time);
  if (!m) throw new Error(`알 수 없는 시각: ${time}`);
  const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return sec < 4 * 3600 ? sec + 86_400 : sec;
}

/** 원본이 한 역의 정차 시간을 길게 잘못 적었을 때 출발 시각을 바로잡는다. */
export function correctRowDwell(rows: RawRow[], fix: { lineNm: string; wkndSe: string; stnNm: string; wrong: number; right: number }): RawRow[] {
  const write = (sec: number) => [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return rows.map((r) => {
    if (r.lineNm !== fix.lineNm || r.wkndSe !== fix.wkndSe || r.stnNm !== fix.stnNm) return r;
    const arr = parseTime(r.trainArvlTm), dep = parseTime(r.trainDptreTm);
    return arr !== undefined && dep !== undefined && dep - arr >= fix.wrong ? { ...r, trainDptreTm: write(arr + fix.right) } : r;
  });
}

interface Draft { id: string; line: string; day: ServiceDay; dir: string; trainNo: string; dest: string; next: string; path: string[]; stops: { code: string; arr: number; dep: number; ends?: boolean; pass?: boolean }[] }

function problemOf(t: Draft, pairs: Map<string, number>, minPairCount: number): DropReason | undefined {
  if (t.stops.length < 2) return "single";
  const steps = t.stops.slice(1).map((s, i) => [t.stops[i], s] as const);
  if (t.stops.some((s) => s.arr > s.dep) || steps.some(([a, b]) => b.arr <= a.dep)) return "order";
  if (steps.some(([a, b]) => b.arr - a.dep > MAX_GAP_SEC)) return "gap";
  if (t.path.slice(1).some((code, i) => pairs.get(`${t.line}|${t.path[i]}|${code}`)! < minPairCount)) return "rare";
}

export function normalize(rows: RawRow[], o: { version: string; transfers?: OfficialTransfer[]; minPairCount?: number }): Normalized {
  const minPairCount = o.minPairCount ?? 5;
  const report: Report = { total: {}, dropped: {}, strayRows: 0, joined: 0 };
  const names = new Map<string, Stop>();
  const groups = new Map<string, { row: RawRow; seen: Set<string>; stops: Draft["stops"] }>();

  for (const source of rows) {
    const row = source.stnNm && RENAMED[source.stnNm] ? { ...source, stnNm: RENAMED[source.stnNm] } : source;
    const line = LINES[row.lineNm], day = DAYS[row.wkndSe];
    const dep = parseTime(row.trainDptreTm), written = parseTime(row.trainArvlTm);
    const arr = written !== undefined && dep !== undefined && dep - written > MAX_DWELL_SEC ? dep : written;
    if (!line || !day || !row.stnCd || !row.stnNm || (arr ?? dep) === undefined) continue;
    const stop = names.get(row.stnCd);
    if (stop && (stop.line !== line || stop.name !== row.stnNm)) throw new Error(`역 코드가 겹칩니다: ${row.stnCd}`);
    if (!stop) names.set(row.stnCd, { id: row.stnCd, line, name: row.stnNm, station: stationOf(row.stnNm) });
    const id = [line, day, row.upbdnbSe, row.trainno, row.dptreStnCd, row.arvlStnCd].join("|");
    let g = groups.get(id);
    if (!g) groups.set(id, (g = { row, seen: new Set(), stops: [] }));
    if (g.row.vldBgngDt !== row.vldBgngDt) throw new Error(`유효 기간이 다른 시간표가 섞였습니다: ${id}`);
    const key = `${row.stnCd}|${arr}|${dep}`;
    if (g.seen.has(key)) continue;
    g.seen.add(key);
    g.stops.push({ code: row.stnCd, arr: (arr ?? dep)!, dep: (dep ?? arr)!, ends: dep === undefined, pass: arr === undefined });
  }

  const drafts: Draft[] = [];
  const pairs = new Map<string, number>();
  for (const [id, { row, stops }] of groups) {
    stops.sort((a, b) => a.arr - b.arr || a.dep - b.dep);
    // 표기된 출발역보다 앞이거나 종착역보다 뒤인 행은 잘못된 행이다.
    const first = Math.max(0, stops.findIndex((s) => s.code === row.dptreStnCd));
    const last = stops.findLastIndex((s) => s.code === row.arvlStnCd);
    const whole = stops.slice(first, last > first ? last + 1 : undefined);
    report.strayRows += stops.length - whole.length;
    // 시발역도 종착역도 아닌데 도착 시각이 없으면 급행이 서지 않고 지나가는 역이다. 종착역에 도착 시각이 없는 노선이 있다(5호선 하남검단산).
    const kept = whole.filter((s, i) => i === 0 || !s.pass || (i === whole.length - 1 && s.code === row.arvlStnCd));
    const line = LINES[row.lineNm];
    // 표기된 종착역이 틀린 열차가 있다(9호선 심야). 출발 시각이 없는 마지막 역이 실제 종착역이다.
    drafts.push({ id, line, day: DAYS[row.wkndSe], dir: row.upbdnbSe, trainNo: row.trainno, dest: (whole.at(-1)?.ends ? whole.at(-1)!.code : row.arvlStnCd) ?? "", next: row.lnkgTrainno ?? "", path: whole.map((s) => s.code), stops: kept });
    whole.slice(1).forEach((s, i) => { const k = `${line}|${whole[i].code}|${s.code}`; pairs.set(k, (pairs.get(k) ?? 0) + 1); });
  }

  const good: Draft[] = [];
  for (const t of drafts) {
    report.total[t.line] = (report.total[t.line] ?? 0) + 1;
    const why = problemOf(t, pairs, minPairCount);
    if (!why) { good.push(t); continue; }
    const d = (report.dropped[t.line] ??= {});
    d[why] = (d[why] ?? 0) + 1;
  }

  // 이어 달리는 열차 찾기
  const byStart = new Map<string, Draft[]>();
  for (const t of good) {
    const k = `${t.line}|${t.day}|${t.trainNo}|${t.stops[0].code}`;
    byStart.set(k, [...(byStart.get(k) ?? []), t]);
  }
  const nextOf = new Map<Draft, Draft>(), hasPrev = new Set<Draft>();
  for (const t of good) {
    const end = t.stops.at(-1)!;
    const next = t.next && byStart.get(`${t.line}|${t.day}|${t.next}|${end.code}`)?.find((n) => {
      const wait = n.stops[0].dep - end.arr;
      return !hasPrev.has(n) && isThrough(t.line, end.code, t.dir, n.dir) && wait >= 0 && wait <= MAX_JOIN_SEC;
    });
    if (next) { nextOf.set(t, next); hasPrev.add(next); report.joined++; }
  }

  const used = new Set(good.flatMap((t) => t.stops.map((s) => s.code)));
  const stops = [...names.values()].filter((s) => used.has(s.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const index = new Map(stops.map((s, i) => [s.id, i]));
  const trips: Trip[] = [];
  for (const head of good) {
    if (hasPrev.has(head)) continue;
    const trip: Trip = { id: head.id, line: head.line, day: head.day, stops: [], parts: [] };
    for (let t: Draft | undefined = head; t; t = nextOf.get(t)) {
      const times = t.stops.map((s): StopTime => [index.get(s.code)!, s.arr, s.dep]);
      const joint = trip.stops.at(-1);
      if (joint) joint[2] = times.shift()![2];
      trip.parts.push({ from: Math.max(0, trip.stops.length - 1), trainNo: t.trainNo, dest: names.get(t.dest)?.name ?? names.get(t.stops.at(-1)!.code)!.name });
      trip.stops.push(...times);
    }
    trips.push(trip);
  }
  trips.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { dataset: { version: o.version, stops, trips, transfers: o.transfers ?? [] }, report };
}

const MAX_DROP_RATE_INCREASE = 0.02;

/** 새 시간표를 쓰면 안 되는 이유. 비어 있으면 통과다. */
export function compareWithPrevious(prev: Normalized, next: Normalized): string[] {
  const served = (n: Normalized, day: ServiceDay) =>
    new Map(n.dataset.trips.filter((t) => t.day === day).flatMap((t) => t.stops.map((s) => [n.dataset.stops[s[0]].id, `${t.line} ${n.dataset.stops[s[0]].name}`])));
  const rate = (n: Normalized, line: string) =>
    Object.values(n.report.dropped[line] ?? {}).reduce((a, b) => a + b, 0) / (n.report.total[line] || 1);
  const problems: string[] = [];
  for (const day of ["weekday", "weekend"] as const) {
    const now = served(next, day);
    const lost = [...served(prev, day)].filter(([id]) => !now.has(id)).map(([, name]) => name);
    if (lost.length) problems.push(`${day} 자료가 사라진 역 ${lost.length}곳: ${lost.slice(0, 5).join(", ")}`);
  }
  for (const line of Object.keys(next.report.total)) {
    if (rate(next, line) > rate(prev, line) + MAX_DROP_RATE_INCREASE) problems.push(`${line}의 버린 열차 비율이 크게 늘었습니다`);
  }
  return problems;
}
