// 특정 시점에 유효한 시간표 전체를 받아 data/raw/timetable-날짜.json에 저장한다. 다음 단계는 build.ts다.
// 실행: node --env-file=.env.local scripts/timetable/collect-api.ts 2026-12-23T12:00:00
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
const key = process.env.DATA_GO_KR_SERVICE_KEY!.trim();
const searchDt = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(searchDt ?? "")) throw new Error("기준 시각이 필요합니다. 예: 2026-12-23T12:00:00");
const SIZE = 20000;
let calls = 0;
async function get(lineNm: string, upbdnbSe: string, wkndSe: string, tmprTmtblYn: string, pageNo: number) {
  const p = new URLSearchParams({ serviceKey: key, dataType: "JSON", pageNo: String(pageNo), numOfRows: String(SIZE), lineNm, upbdnbSe, wkndSe, tmprTmtblYn, searchDt });
  for (let n = 1; ; n++) {
    calls++;
    try {
      const res = await fetch(`https://apis.data.go.kr/B553766/schedule/getTrainSch?${p}`, { signal: AbortSignal.timeout(90_000) });
      const j = JSON.parse(await res.text()).response;
      if (j.header.resultCode !== "00") throw new Error(j.header.resultMsg);
      return { total: Number(j.body.totalCount), rows: [j.body.items?.item ?? []].flat() as any[] };
    } catch (e) {
      if (n === 3) throw new Error(String(e).replaceAll(key, "<key>"));
      await new Promise((r) => setTimeout(r, 1500 * n));
    }
  }
}
// 포함 검색이라 "선"으로 대부분의 노선을 한 번에 받는다. 공휴일과 상시는 비어 있지만 생기면 알아채려고 함께 조회한다.
const jobs = ["선", "공항철도"].flatMap((l) => ["상행", "하행", "내선", "외선"].flatMap((d) => ["평일", "주말", "공휴일", "상시"].flatMap((w) => ["N", "Y"].map((t) => [l, d, w, t]))));
const all: any[] = [];
const work = async () => {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [l, d, w, t] = j;
    const first = await get(l, d, w, t, 1);
    const rows = first.rows;
    for (let p = 2; (p - 1) * SIZE < first.total; p++) rows.push(...(await get(l, d, w, t, p)).rows);
    if (rows.length !== first.total) throw new Error(`${l} ${d} ${w}: ${first.total}건 중 ${rows.length}건만 받았습니다`);
    if (rows.length) console.log(l, d, w, `임시=${t}`, rows.length);
    if (rows.length && (t === "Y" || w === "공휴일" || w === "상시")) console.warn("확인 필요: 지금 엔진이 쓰지 않는 종류의 시간표가 있습니다");
    all.push(...rows);
  }
};
await Promise.all([work(), work(), work()]);
// 받은 순서와 관계없이 같은 내용이면 같은 해시가 되게 한다.
const text = JSON.stringify(all.map((r) => JSON.stringify(r)).sort().map((r) => JSON.parse(r)));
const file = `data/raw/timetable-${searchDt.slice(0, 10)}.json`;
writeFileSync(file, text);
console.log(file, "행", all.length, "호출", calls, "sha256", createHash("sha256").update(text).digest("hex"));
