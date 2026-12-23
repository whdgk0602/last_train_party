// 열차 번호를 지우고 다시 이어 본다. 이동 시간은 다른 요일 자료에서만 배운다.
// 실행: node scripts/verify/link-check.ts
import { linkTrains, runTimes, type Call } from "../../src/core/timetable/link.ts";
import { readDataset } from "../../src/core/timetable/store.ts";

const data = readDataset();
/** 이어 달리는 순환선은 정류장이 두 번 나와 이 방법의 대상이 아니다. */
const lines = [...new Set(data.trips.map((t) => t.line))].filter((l) => l !== "2호선" && l !== "6호선");
const key = (t: Call[]) => t.map((c) => `${c.stop},${c.arr},${c.dep}`).join(" ");
for (const line of lines) for (const day of ["weekday", "weekend"] as const) {
  const trains = (d: string) => data.trips.filter((t) => t.line === line && t.day === d).map((t) => t.stops.map(([s, arr, dep], i): Call => ({ stop: data.stops[s].id, arr: i ? arr : undefined, dep: i < t.stops.length - 1 ? dep : undefined, dest: data.stops[t.stops.at(-1)![0]].name })));
  const truth = trains(day), started = performance.now();
  const calls = truth.flat().sort((a, b) => (a.stop < b.stop ? -1 : a.stop > b.stop ? 1 : (a.arr ?? a.dep)! - (b.arr ?? b.dep)!));
  const r = linkTrains(calls, runTimes(trains(day === "weekday" ? "weekend" : "weekday")));
  const answer = new Set(truth.map(key)), right = r.trains.filter((t) => answer.has(key(t))).length;
  console.log(line, day, `열차 ${truth.length}, 완전 일치 ${right}, 못 이은 행 ${r.loose}, 구분 불가 ${r.ambiguous}, ${Math.round(performance.now() - started)}ms`);
}
