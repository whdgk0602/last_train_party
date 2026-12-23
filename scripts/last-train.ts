// 실행: npm run last-train -- 강남 모란 2026-12-23
import { createPlanner, type Journey, type Warning } from "../src/core/routing/last-train.ts";
import { serviceDateOf, toKoreanDateTime } from "../src/core/service-day/service-day.ts";
import { stationOf } from "../src/core/timetable/normalize.ts";
import { readDataset } from "../src/core/timetable/store.ts";

const [originName, homeName, date = serviceDateOf(new Date())] = process.argv.slice(2);
if (!originName || !homeName) {
  console.error("사용법: npm run last-train -- 출발역 도착역 [운행일 YYYY-MM-DD]");
  process.exit(1);
}
const data = readDataset();
const stopName = new Map(data.stops.map((s) => [s.id, s.name]));
const known = new Set(data.stops.map((s) => s.station));
const toStation = (input: string) => {
  const name = known.has(input) ? input : input.replace(/역$/, "");
  const station = stationOf(name);
  if (!known.has(station)) { console.error(`지원하지 않는 역입니다: ${input}`); process.exit(1); }
  return station;
};
const WARNINGS: Record<Warning, string> = {
  estimated_transfer: "공식 환승 시간이 없어 추정한 구간이 있습니다",
  origin_partial_data: "출발역의 일부 노선은 이 날짜의 시간표가 없습니다. 더 늦은 열차가 있을 수 있습니다",
  home_partial_data: "도착역의 일부 노선은 이 날짜의 시간표가 없습니다. 더 늦은 열차가 있을 수 있습니다",
};
const REASONS = { same_station: "출발역과 도착역이 같습니다", no_route: "지원하는 노선으로 갈 수 있는 경로가 없습니다", data_problem: "이 날짜의 시간표가 없어 계산할 수 없습니다" };

const clock = (sec: number) => { const k = toKoreanDateTime(date, sec); return k.date === date ? k.time : `${k.time}(다음 날)`; };
function show(title: string, j: Journey) {
  console.log(`\n${title}: ${clock(j.legs[0].departureSec)} 출발 → ${clock(j.legs.at(-1)!.arrivalSec)} 도착, 환승 ${j.transfers.length}회`);
  j.legs.forEach((l, i) => {
    const t = j.transfers[i - 1];
    if (t) console.log(`  환승 ${Math.ceil(t.appliedSec / 60)}분${t.estimated ? "(추정)" : ""}, 여유 ${Math.floor((l.departureSec - j.legs[i - 1].arrivalSec - t.appliedSec) / 60)}분`);
    console.log(`  ${l.lineId} ${l.headsign}행 ${l.trainNo}: ${stopName.get(l.fromStopId)} ${clock(l.departureSec)} → ${stopName.get(l.toStopId)} ${clock(l.arrivalSec)}`);
  });
}

const r = createPlanner(data)(toStation(originName), toStation(homeName), date);
console.log(`${originName} → ${homeName}, 운행일 ${date}, 시간표 ${r.datasetVersion}`);
if (r.status === "unavailable") console.log(REASONS[r.reason]);
else {
  show("막차", r.journey);
  if (r.earlierJourney) show("한 편 이른 경로", r.earlierJourney); else console.log("\n한 편 이른 경로: 없음");
}
for (const w of r.warnings) console.log(`주의: ${WARNINGS[w]}`);
console.log("시간표 기준이며 실제 운행과 다를 수 있습니다.");
