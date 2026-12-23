// M0 조사용. API 전체 수집본에서 열차별 정차 순서를 복원하고 품질을 점검한다.
// 실행: node scripts/timetable/inspect-api.ts data/raw/api-full.json ["노선|요일|방향|열차번호" ...]
import { readFileSync } from "node:fs";
type S = { id: string; name: string; arr?: number; dep?: number; r: any };
const sec = (t: string | null) => { if (!t) return undefined; const [h, m, s] = t.split(":").map(Number); const v = h * 3600 + m * 60 + s; return h < 4 ? v + 86400 : v; };
const hms = (v?: number) => v === undefined ? "--:--:--" : [v / 3600, (v / 60) % 60, v % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
const rows: any[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
const trips = new Map<string, S[]>();
const seen = new Set<string>();
for (const r of rows) {
  if (!r.stnCd || !r.stnNm) continue;
  const k = [r.lineNm, r.wkndSe, r.upbdnbSe, r.trainno].join("|");
  const dup = [k, r.stnCd, r.trainArvlTm, r.trainDptreTm].join("|");
  if (seen.has(dup)) continue; seen.add(dup);
  if (!trips.has(k)) trips.set(k, []);
  trips.get(k)!.push({ id: r.stnCd, name: r.stnNm, arr: sec(r.trainArvlTm), dep: sec(r.trainDptreTm), r });
}
for (const s of trips.values()) s.sort((a, b) => (a.arr ?? a.dep)! - (b.arr ?? b.dep)!);
const adj = new Map<string, number>();
const plain = (s: S[]) => s.every((x) => x.r.etrnYn === "N");
for (const [k, s] of trips) if (plain(s)) for (let i = 1; i < s.length; i++) { const p = `${k.split("|")[0]}|${s[i - 1].name}>${s[i].name}`; adj.set(p, (adj.get(p) ?? 0) + 1); }
const stat: any = {}, ex: any = {};
for (const [k, s] of trips) {
  const [line, day] = k.split("|"), L = `${line} ${day}`;
  const q = (stat[L] ??= { 열차: 0, 정상: 0, 한역뿐: 0, 출발역다름: 0, 종착역다름: 0, 시각역전: 0, 긴공백: 0, 드문연결: 0, 기간섞임: 0 });
  const bad = new Set<string>();
  if (s.length < 2) bad.add("한역뿐");
  if (s[0].id !== s[0].r.dptreStnCd) bad.add("출발역다름");
  if (s.at(-1)!.id !== s[0].r.arvlStnCd) bad.add("종착역다름");
  s.forEach((x, i) => { if (x.arr !== undefined && x.dep !== undefined && x.arr > x.dep) bad.add("시각역전");
    if (i) { const a = (s[i - 1].dep ?? s[i - 1].arr)!, b = (x.arr ?? x.dep)!; if (b < a) bad.add("시각역전"); if (b - a > 900) bad.add("긴공백");
      if (plain(s) && adj.get(`${line}|${s[i - 1].name}>${x.name}`)! <= 4) bad.add("드문연결"); } });
  if (new Set(s.map((x) => x.r.vldBgngDt + x.r.arvlStnCd + x.r.dptreStnCd)).size > 1) bad.add("기간섞임");
  q.열차++; if (!bad.size) q.정상++;
  for (const b of bad) { q[b]++; const a = (ex[`${L} ${b}`] ??= []); if (a.length < 2) a.push(k.split("|").slice(2).join("|")); }
}
console.table(stat); console.log(JSON.stringify(ex));
for (const k of process.argv.slice(3)) { const s = trips.get(k); console.log("\n" + k, s ? `${s[0].r.dptreStnNm}→${s[0].r.arvlStnNm} ${s.length}역 ` + s.map((x) => `${x.name} ${hms(x.arr)}/${hms(x.dep)}`).join(" | ") : "없음"); }
