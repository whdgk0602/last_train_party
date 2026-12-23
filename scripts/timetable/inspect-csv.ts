// M0 조사용. 공식 CSV(OA-22522)에서 열차별 정차 순서를 복원하고 품질을 점검한다.
// 실행: node scripts/timetable/inspect-csv.ts data/raw/seoulmetro-timetable-250930.csv
import { readFileSync } from "node:fs";

type Row = Record<string, string>;
type Stop = { id: string; name: string; arr?: number; dep?: number; from: string; to: string };

function parseCsv(path: string): Row[] {
  const lines = readFileSync(path, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const cells = (line: string) =>
    [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, ""));
  const head = cells(lines[0]).filter(Boolean);
  return lines.slice(1).map((l) => {
    const c = cells(l);
    return Object.fromEntries(head.map((h, i) => [h, c[i] ?? ""]));
  });
}
// 00:00:00과 빈 값은 "시각 없음"으로 본다. 자정은 이 파일에서 24:00:00으로 표기된다.
const sec = (t: string) => {
  if (!t || t === "00:00:00") return undefined;
  const [h, m, s] = t.split(":").map(Number);
  const v = h * 3600 + m * 60 + s;
  return h < 4 ? v + 86400 : v;
};
const hms = (v?: number) =>
  v === undefined ? "--:--:--" : [v / 3600, (v / 60) % 60, v % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
const at = (s: Stop) => s.dep ?? s.arr ?? Infinity;

const rows = parseCsv(process.argv[2]);
const trips = new Map<string, Stop[]>();
for (const r of rows) {
  if (!r.WEEKTAG || !r.SI_ID) continue;
  const key = [r.LINE, r.WEEKTAG, r.INOUTTAG, r.TRAIN_NO].join("|");
  if (!trips.has(key)) trips.set(key, []);
  trips.get(key)!.push({ id: r.SI_ID, name: r.STATION_NM, arr: sec(r.STT), dep: sec(r.EDT), from: r.ST_STT_NM, to: r.ED_STT_NM });
}
for (const s of trips.values()) s.sort((a, b) => (a.arr ?? a.dep ?? Infinity) - (b.arr ?? b.dep ?? Infinity));

const stat: Record<string, Record<string, number>> = {};
const samples: Record<string, string[]> = {};
for (const [key, s] of trips) {
  const line = key.split("|")[0];
  const q = (stat[line] ??= { trips: 0, single: 0, noTime: 0, arrAfterDep: 0, overlap: 0, bigGap: 0, sameTwice: 0, firstMismatch: 0, lastMismatch: 0 });
  const hit = (k: string) => { q[k]++; const a = (samples[`${line} ${k}`] ??= []); if (a.length < 2) a.push(key); };
  q.trips++;
  if (s.length < 2) hit("single");
  if (s.some((x) => at(x) === Infinity)) hit("noTime");
  if (s.some((x) => x.arr !== undefined && x.dep !== undefined && x.arr > x.dep)) hit("arrAfterDep");
  let overlap = false, gap = false;
  for (let i = 1; i < s.length; i++) {
    const a = at(s[i - 1]), b = s[i].arr ?? s[i].dep ?? Infinity;
    if (b < a) overlap = true;
    if (b !== Infinity && b - a > 15 * 60) gap = true;
  }
  if (overlap) hit("overlap");
  if (gap) hit("bigGap");
  if (new Set(s.map((x) => x.id)).size < s.length) hit("sameTwice");
  const norm = (n: string) => n.replace(/\(.*\)/, "").replace(/역$/, "");
  if (s[0].from && norm(s[0].from) !== norm(s[0].name)) hit("firstMismatch");
  if (s[0].to && norm(s[0].to) !== norm(s.at(-1)!.name)) hit("lastMismatch");
}
console.table(stat);
console.log(samples);

const show = (key: string) => {
  const s = trips.get(key);
  if (!s) return console.log(key, "없음");
  console.log(`\n${key} 표기 ${s[0].from}→${s[0].to} 정차 ${s.length}\n` + s.map((x) => `${x.id}${x.name} ${hms(x.arr)}/${hms(x.dep)}`).join(" | "));
};
// 지정한 역들을 지나는 평일 마지막 열차를 찾아 보여준다.
const lastThrough = (line: string, ids: string[], minStops = 2) =>
  [...trips].filter(([k, s]) => k.startsWith(`${line}|DAY|`) && s.length >= minStops && ids.every((id) => s.some((x) => x.id === id)))
    .sort((a, b) => at(b[1][0]) - at(a[1][0]))[0]?.[0] ?? "";
if (process.argv[3]) process.argv.slice(3).forEach(show);
else [
  lastThrough("8", ["2805", "2827"]), lastThrough("2", ["0211", "0222", "0239"], 40), lastThrough("2", ["0244", "0246"]),
  lastThrough("2", ["0247", "0200"]), lastThrough("5", ["2549", "2561"]), lastThrough("5", ["2549", "2566"]),
  lastThrough("6", ["2611", "2613", "2617"]), lastThrough("4", ["0433", "1762"]),
].forEach(show);
