// 우리 시간표에만 있는 밤 열차와, 공식보다 1분 늦게 떠난다고 적힌 역을 찾는다. 공식에 없는 열차를 쓰면 막차를 늦게 안내할 수 있다.
// 실행: node scripts/eval/ghosts.ts <공식 밤 열차 파일>
import { readFileSync } from "node:fs";
import { stationOf } from "../../src/core/timetable/normalize.ts";
import { readDataset } from "../../src/core/timetable/store.ts";
import type { OfficialTrain } from "./collect-official.ts";
import { cleanStops, minutes } from "./truth.ts";

const data = readDataset(), seen = new Set<string>(), official = new Set<string>();
const lineOf = (l: string) => (l === "인천선" ? "인천1호선" : l.replace(/^0(\d호선)$/, "$1"));
for (const t of Object.values(JSON.parse(readFileSync(process.argv[2], "utf8")) as Record<string, OfficialTrain>)) {
  const line = lineOf(t.line);
  // 신분당선은 여러 운행이 섞여 와서 정리하지 않은 시각을 그대로 쓴다.
  const stops = line === "신분당선" ? t.stops.map(([n, a, d]) => ({ station: n.replace(/\(.*\)$/, "").trim(), dep: minutes(d) ?? minutes(a) ?? 1440 })) : cleanStops(t.stops).slice(0, -1);
  // 신분당선은 다음 역을 알 수 없어 1분 비교에서 뺀다.
  if (line !== "신분당선") cleanStops(t.stops).forEach((s, i, all) => { if (all[i + 1]) official.add([line, t.week, stationOf(s.station), stationOf(all[i + 1].station), s.dep].join("|")); });
  for (const s of stops) for (const near of [-1, 0, 1]) seen.add([line, t.week, stationOf(s.station), s.dep + near].join("|"));
}
const clock = (s: number) => `${String(Math.floor(s / 3600) % 24).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}`;
const totals: Record<string, number> = {}, late = new Map<string, string[]>();
for (const t of data.trips) for (const week of t.day === "weekday" ? ["1"] : ["2", "3"]) {
  const night = t.stops.slice(0, -1).filter(([, , dep]) => dep >= 22 * 3600);
  if (!night.length) continue;
  const line = t.line, bad = night.filter(([s, , dep]) => !seen.has([line, week, data.stops[s].station, Math.floor(dep / 60)].join("|")));
  totals[line] = (totals[line] ?? 0) + 1;
  t.stops.forEach(([s, , dep], i) => {
    if (!t.stops[i + 1] || dep < 22 * 3600) return;
    const edge = [line, week, data.stops[s].station, data.stops[t.stops[i + 1][0]].station].join("|"), m = Math.floor(dep / 60);
    if (!official.has(`${edge}|${m}`) && official.has(`${edge}|${m - 1}`)) late.set(edge, [...(late.get(edge) ?? []), clock(dep)]);
  });
  if (!bad.length) continue;
  const at = (x: (typeof night)[number]) => `${data.stops[x[0]].name}(${data.stops[x[0]].id}) ${clock(x[2])}`;
  console.log(line, ({ 1: "평일", 2: "토", 3: "휴일" } as Record<string, string>)[week], t.parts.map((p) => p.trainNo).slice(-2).join("/"), `${data.stops[t.stops[0][0]].name}→${data.stops[t.stops.at(-1)![0]].name}`, `없는 정차 ${bad.length}/${night.length}: ${at(bad[0])} ~ ${at(bad.at(-1)!)}`);
}
for (const [edge, times] of late) console.log("1분 늦음", edge, times.join(" "));
console.log("살펴본 밤 열차(요일별)", totals);
