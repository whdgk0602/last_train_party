// TAGO 지하철정보에서 역별 시간표를 받는다. 열차 번호가 없다. 휴일(03)을 주말 시간표로 쓴다. 토요일(02)은 비어 있다.
// 초당 호출 제한이 있어 하나씩 천천히 받는다. 중간에 멈추면 같은 날 다시 실행해 이어 받는다.
// 실행: node --env-file=.env.local scripts/timetable/collect-tago.ts
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const key = process.env.DATA_GO_KR_SERVICE_KEY;
if (!key) throw new Error("DATA_GO_KR_SERVICE_KEY가 없습니다");
const encoded = key.includes("%") ? key : encodeURIComponent(key);
const hide = (s: unknown) => String(s).replaceAll(key, "<key>").replaceAll(encoded, "<key>");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** TAGO 노선 이름 → 우리 노선 이름 */
const LINES: Record<string, string> = { 신분당: "신분당선", 공항: "공항철도", "1호선": "1호선" };
/** 이름이 같은 부산·대구·대전·광주 1호선을 뺀다. */
const CAPITAL = /^MTR(KR1|S11|DXD|ARA)/;
const GAP_MS = 250;

async function get(operation: string, params: Record<string, string>): Promise<any[]> {
  for (let n = 1; ; n++) {
    await sleep(GAP_MS);
    let problem: string;
    try {
      const query = new URLSearchParams({ _type: "json", numOfRows: "3000", pageNo: "1", ...params });
      const res = await fetch(`https://apis.data.go.kr/1613000/SubwayInfo/${operation}?serviceKey=${encoded}&${query}`, { signal: AbortSignal.timeout(10_000) });
      const text = await res.text();
      if (res.ok) {
        const { header, body } = JSON.parse(text).response;
        const rows = [body.items?.item ?? []].flat();
        if (header.resultCode === "00" && rows.length === Number(body.totalCount)) return rows;
        problem = `${header.resultMsg} ${rows.length}/${body.totalCount}`;
      } else problem = `${res.status} ${/"errMsg":\s*"([^"]+)/.exec(text)?.[1] ?? ""}`;
    } catch (e) { problem = hide(e); }
    console.warn(`다시 시도 ${n} ${params.subwayStationId ?? "역 목록"}: ${problem}`);
    if (n === 6) throw new Error(`${operation} ${JSON.stringify(params)}: ${problem}`);
    await sleep(5000 * n);
  }
}

type Entry = { line: string; id: string; name: string; day: string; dir: string; times: [arr: string, dep: string, dest: string][] };
const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10), file = `data/raw/tago-${today}.json`, part = `${file}.part`;
mkdirSync("data/raw", { recursive: true });
const out: Record<string, Entry> = existsSync(part) ? JSON.parse(readFileSync(part, "utf8")) : {};
const all = await get("GetKwrdFndSubwaySttnList", { subwayStationName: "" });
for (const route of Object.keys(LINES)) {
  const stations = all.filter((s) => s.subwayRouteName === route && CAPITAL.test(s.subwayStationId));
  for (const s of stations) for (const day of ["01", "03"]) for (const dir of ["U", "D"]) {
    const id = [s.subwayStationId, day, dir].join();
    if (out[id]) continue;
    const rows = await get("GetSubwaySttnAcctoSchdulList", { subwayStationId: s.subwayStationId, dailyTypeCode: day, upDownTypeCode: dir });
    out[id] = { line: LINES[route], id: s.subwayStationId, name: s.subwayStationName, day: day === "01" ? "weekday" : "weekend", dir, times: rows.map((r) => [String(r.arrTime), String(r.depTime), r.endSubwayStationNm]) };
  }
  writeFileSync(part, JSON.stringify(out));
  console.log(route, "역", stations.length, "완료");
}
const text = JSON.stringify(Object.keys(out).sort().map((k) => out[k]));
writeFileSync(part, text);
renameSync(part, file);
console.log(file, "행", Object.values(out).reduce((n, o) => n + o.times.length, 0), "빈 응답", Object.values(out).filter((o) => !o.times.length).length, "sha256", createHash("sha256").update(text).digest("hex").slice(0, 12));
