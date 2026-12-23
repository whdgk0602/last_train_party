// M0 조사용. 시간표 API의 실제 응답을 가공하지 않고 data/raw/api에 저장한다.
// 실행: node --env-file=.env.local scripts/timetable/probe-api.ts [호선] [상하행] [주말구분] [이름=값 ...]
// 예:   node --env-file=.env.local scripts/timetable/probe-api.ts 8호선 하행 평일 stnNm=잠실
import { mkdirSync, writeFileSync } from "node:fs";

const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
if (!key) {
  console.error("DATA_GO_KR_SERVICE_KEY가 없습니다. .env.local에 일반 인증키(Decoding)를 넣어 주세요.");
  process.exit(1);
}
const [lineNm = "8호선", upbdnbSe = "하행", wkndSe = "평일", ...extra] = process.argv.slice(2);
const params = new URLSearchParams({
  dataType: "JSON", pageNo: "1", numOfRows: "10", tmprTmtblYn: "N", lineNm, upbdnbSe, wkndSe,
  ...Object.fromEntries(extra.map((e) => [e.slice(0, e.indexOf("=")), e.slice(e.indexOf("=") + 1)])),
});
const label = params.toString();
params.set("serviceKey", key);
const res = await fetch(`https://apis.data.go.kr/B553766/schedule/getTrainSch?${params}`, { signal: AbortSignal.timeout(30_000) });
const body = (await res.text()).replaceAll(key, "<key>");
mkdirSync("data/raw/api", { recursive: true });
const file = `data/raw/api/${Date.now()}.txt`;
writeFileSync(file, `${decodeURIComponent(label)}\nHTTP ${res.status}\n${body}`);
console.log(`HTTP ${res.status} ${res.headers.get("content-type")} → ${file}\n${body.slice(0, 4000)}`);
