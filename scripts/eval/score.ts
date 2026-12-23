// 고정한 구간에서 서비스의 안내를 공식 시각으로 구한 정답과 비교한다.
// 실행: node scripts/eval/score.ts <공식 밤 열차 파일> <구간 파일> [조정|최종]
import { readFileSync } from "node:fs";
import { createPlanner } from "../../src/core/routing/last-train.ts";
import { readDataset } from "../../src/core/timetable/store.ts";
import { stationOf } from "../../src/core/timetable/normalize.ts";
import { makeTransferLookup } from "../../src/core/timetable/transfers.ts";
import type { OfficialTrain } from "./collect-official.ts";
import { latestDeparture, minutes, splitBackward, type TruthTrain } from "./truth.ts";

const [officialPath, segmentPath, only] = process.argv.slice(2);
const data = readDataset(), plan = createPlanner(data), lookup = makeTransferLookup(data.transfers);
const stops = new Map(data.stops.map((s) => [s.id, s])), at = new Map(data.stops.map((s) => [`${s.line}|${s.station}`, s]));
const lineOf = (l: string) => (l === "인천선" ? "인천1호선" : l.replace(/^0(\d호선)$/, "$1"));
const unknown = new Set<string>();
const weeks = new Map<string, TruthTrain[]>();
let filled = 0;
for (const t of Object.values(JSON.parse(readFileSync(officialPath, "utf8")) as Record<string, OfficialTrain>)) {
  const line = lineOf(t.line), list: TruthTrain["stops"] = [];
  t.stops.forEach(([name, a, d], i) => {
    const station = stationOf(name.replace(/\(.*\)$/, "").trim());
    if (!at.has(`${line}|${station}`)) { unknown.add(`${line} ${name}`); return; }
    let arr = minutes(a) ?? minutes(d), dep = minutes(d) ?? minutes(a);
    // 00:00은 빈칸으로 나온다. 앞뒤가 23시대와 0시대일 때만 채운다.
    const before = list.at(-1)?.dep, rest = t.stops.slice(i + 1), after = rest.map((s) => minutes(s[1]) ?? minutes(s[2])).find((x) => x !== undefined);
    if (arr === undefined && before !== undefined && before >= 1435 && before < 1440 && (rest.length ? after !== undefined && after > 1440 && after <= 1445 : true)) { arr = dep = 1440; filled++; }
    if (arr !== undefined) list.push({ station, arr, dep: dep! });
  });
  weeks.set(t.week, [...(weeks.get(t.week) ?? []), ...splitBackward({ line, no: t.no, stops: list })]);
}
const walk = (station: string, from: string, to: string) => lookup(at.get(`${from}|${station}`)!, at.get(`${to}|${station}`)!).appliedSec;
const clock = (m: number | undefined) => (m === undefined ? "없음" : `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
/** 안내한 열차가 공식 자료에도 같은 분에 있는가. ±1분은 초를 버리는 방식의 차이로 본다. 성수와 응암에서는 번호만 바뀌고 이어 달린다. */
const THROUGH: Record<string, string> = { "2호선": "성수", "6호선": "응암" };
function exists(trains: TruthTrain[], line: string, from: string, to: string, dep: number, arr: number, joined = false): boolean {
  return trains.some((t) => {
    if (t.line !== line) return false;
    const i = t.stops.findIndex((s) => s.station === from && Math.abs(s.dep - dep) <= 1);
    if (i < 0) return false;
    if (t.stops.slice(i + 1).some((s) => s.station === to && Math.abs(s.arr - arr) <= 1)) return true;
    const end = t.stops.at(-1)!;
    return !joined && i < t.stops.length - 1 && end.station === THROUGH[line] && [0, 1, 2].some((w) => exists(trains, line, end.station, to, end.arr + w, arr, true));
  });
}

let route = "";
const segments = (JSON.parse(readFileSync(segmentPath, "utf8")) as { origin: string; home: string; date: string; set: string }[]).filter((s) => !only || s.set === only);
const sum = { 구간: segments.length, "늦은 안내": 0, 일치: 0, "이른 안내": 0, "이른 분 합계": 0, "계산 불가": 0, "공식에 없는 열차를 쓴 안내": 0 };
for (const { origin, home, date, set } of segments) {
  const week = date === "2026-12-25" ? "3" : new Date(`${date}T00:00:00Z`).getUTCDay() === 6 ? "2" : "1", trains = weeks.get(week)!;
  const truth = latestDeparture(trains, origin, home, walk, new Set(["2호선|성수", "6호선|응암"]), (p) => { route = p; }), r = plan(origin, home, date);
  if (r.status !== "ok") { sum["계산 불가"]++; console.log(set, date, `${origin}→${home}`, "계산 불가, 정답", clock(truth.sure)); continue; }
  const m = (s: number) => Math.floor(s / 60), dep = m(r.journey.legs[0].departureSec);
  const missing = r.journey.legs.filter((l) => !exists(trains, l.lineId, stops.get(l.fromStopId)!.station, stops.get(l.toStopId)!.station, m(l.departureSec), m(l.arrivalSec)));
  let verdict: string;
  if (truth.maybe === undefined || dep > truth.maybe) { verdict = "늦은 안내"; sum["늦은 안내"]++; }
  else if (dep >= truth.sure!) { verdict = "일치"; sum.일치++; }
  else { verdict = `${truth.sure! - dep}분 이름`; sum["이른 안내"]++; sum["이른 분 합계"] += truth.sure! - dep; }
  if (missing.length) sum["공식에 없는 열차를 쓴 안내"]++;
  console.log(set, date, `${origin}→${home}`, `안내 ${clock(dep)} 정답 ${clock(truth.sure)}${truth.maybe !== truth.sure ? `~${clock(truth.maybe)}` : ""} ${verdict}`, verdict === "일치" ? "" : `\n    정답 경로: ${route}`, missing.length ? `| 공식에 없음: ${missing.map((l) => `${l.lineId} ${stops.get(l.fromStopId)!.name} ${clock(m(l.departureSec))}→${stops.get(l.toStopId)!.name} ${clock(m(l.arrivalSec))}`)}` : "");
}
console.log("공식 밤 열차", [...weeks].map(([w, l]) => `${{ 1: "평일", 2: "토", 3: "휴일" }[w]} ${l.length}`).join(", "), "자정 채움", filled, "모르는 역", [...unknown].join(", ") || "없음");
console.log(sum);
