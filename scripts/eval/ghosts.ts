// 우리 시간표에만 있는 밤 열차를 찾는다. 공식에 없는 열차를 쓰면 막차를 늦게 안내할 수 있다.
// 실행: node scripts/eval/ghosts.ts <공식 밤 열차 파일>
import { readFileSync } from "node:fs";
import { stationOf } from "../../src/core/timetable/normalize.ts";
import { readDataset } from "../../src/core/timetable/store.ts";
import type { OfficialTrain } from "./collect-official.ts";
import { minutes } from "./truth.ts";

const data = readDataset(), seen = new Set<string>();
const lineOf = (l: string) => (l === "인천선" ? "인천1호선" : l.replace(/^0(\d호선)$/, "$1"));
for (const t of Object.values(JSON.parse(readFileSync(process.argv[2], "utf8")) as Record<string, OfficialTrain>)) t.stops.forEach(([name, a, d], i) => {
  const next = t.stops[i + 1]?.[0], before = minutes(t.stops[i - 1]?.[2] ?? "");
  const m = minutes(d) ?? minutes(a) ?? (before !== undefined && before >= 1435 && before <= 1440 ? 1440 : undefined); // 00:00은 빈칸으로 나온다
  if (next && m !== undefined) for (const near of [-1, 0, 1]) seen.add([lineOf(t.line), t.week, stationOf(name.replace(/\(.*\)$/, "").trim()), m + near].join("|"));
});
const clock = (s: number) => `${String(Math.floor(s / 3600) % 24).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}`;
const totals: Record<string, number> = {};
for (const t of data.trips) for (const week of t.day === "weekday" ? ["1"] : ["2", "3"]) {
  const night = t.stops.slice(0, -1).filter(([, , dep]) => dep >= 22 * 3600);
  if (!night.length) continue;
  const line = t.line, bad = night.filter(([s, , dep]) => !seen.has([line, week, data.stops[s].station, Math.floor(dep / 60)].join("|")));
  totals[line] = (totals[line] ?? 0) + 1;
  if (!bad.length || week === "3") continue;
  const at = (x: (typeof night)[number]) => `${data.stops[x[0]].name}(${data.stops[x[0]].id}) ${clock(x[2])}`;
  console.log(line, week === "1" ? "평일" : "주말", t.parts.map((p) => p.trainNo).slice(-2).join("/"), `${data.stops[t.stops[0][0]].name}→${data.stops[t.stops.at(-1)![0]].name}`, `없는 정차 ${bad.length}/${night.length}: ${at(bad[0])} ~ ${at(bad.at(-1)!)}`);
}
console.log("살펴본 밤 열차(요일별)", totals);
