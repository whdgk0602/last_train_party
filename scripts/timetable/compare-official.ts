// 공식 역별 시간표 페이지(st<역 코드>.html)와 우리 시간표를 비교한다. 평가용이며 페이지 내용을 저장소에 넣지 않는다.
// 페이지: http://www.seoulmetro.co.kr/kr/getStationInfo.do?action=time&stationId=<역 코드> (한 장이 3~8MB라 필요한 역만 천천히 받는다)
// 실행: node scripts/timetable/compare-official.ts <페이지 폴더> <역 코드>...
import { readFileSync } from "node:fs";
import { readDataset } from "../../src/core/timetable/store.ts";

const [dir, ...ids] = process.argv.slice(2);
const d = readDataset(), p = (n: number) => String(n).padStart(2, "0");
for (const id of ids) {
  const h = readFileSync(`${dir}/st${id}.html`, "utf8"), i = d.stops.findIndex((s: any) => s.id === id);
  const site: Record<string, Map<string, string>> = { 1: new Map(), 2: new Map(), 3: new Map() };
  for (const m of h.matchAll(/<a href="\/kr\/getTrainInfo.do" title="([^"]*)" time="(\d+)" week="(\d)" train-no="([^"]+)" line="([^"]*)" inouttag="(\d)" >(\d+)분 \(([^)]*)\)/g)) site[m[3]].set(`${m[4]}@${+m[2] % 24}:${m[7]}`, m[8].replace("&gt;", ">"));
  for (const [week, day] of [["1", "weekday"], ["2", "weekend"], ["3", "weekend"]]) {
    const ours = new Map<string, string>();
    for (const t of d.trips) if (t.day === day) t.stops.forEach(([s, , dep]: number[], k: number) => { if (s === i && k < t.stops.length - 1) { const part = t.parts.filter((x: any) => x.from <= k).at(-1)!; ours.set(`${part.trainNo || `${t.id}#${k}`}@${Math.floor(dep / 3600) % 24}:${p(Math.floor(dep / 60) % 60)}`, part.dest); } });
    // 종착역별 마지막 열차 시각 비교. 우리 막차가 더 늦으면 위험하다
    const sec = (k: string) => { const [h, m] = k.split("@")[1].split(":").map(Number); return (h < 4 ? h + 24 : h) * 60 + m; }, f = (n: number) => `${p(Math.floor(n / 60) % 24)}:${p(n % 60)}`;
    const last = (m: Map<string, string>) => { const r = new Map<string, number>(); for (const [k, v] of m) { const dest = v.split(">").at(-1)!.trim(); r.set(dest, Math.max(r.get(dest) ?? 0, sec(k))); } return r; };
    const A = last(site[week]), B = last(ours), times = new Set([...site[week].keys()].map((k) => k.split("@")[1])), same = [...ours.keys()].filter((k) => times.has(k.split("@")[1])).length;
    const a = site[week].size, exact = [...site[week].keys()].filter((k) => ours.has(k)).length;
    const diff = [...B].filter(([k, v]) => A.get(k) !== v && Math.max(v, A.get(k) ?? 0) >= 22 * 60).map(([k, v]) => `${k} 우리 ${f(v)}/공식 ${A.has(k) ? f(A.get(k)!) : "없음"}`);
    console.log(d.stops[i].line, d.stops[i].name, ["", "평일", "토", "휴일"][+week], `공식 ${a} 우리 ${ours.size} 번호+시각 일치 ${exact}`, week === "3" ? "" : `| 다른 막차: ${diff.join(", ") || "없음"}`);
  }
}
