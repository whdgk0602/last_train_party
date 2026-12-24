// 수집한 원본을 정규화·검증해 data/timetable에 저장한다.
// 실행: node scripts/timetable/build.ts data/raw/timetable-2026-12-23.json data/raw/seoulmetro-transfer.csv data/raw/seoulmetro-coordinates.csv data/raw/tago-2026-12-24.json
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";
import { buildCatalog, parseCoordinateCsv } from "../../src/core/stations/catalog.ts";
import { compareWithPrevious, correctRowDwell, normalize, type RawRow } from "../../src/core/timetable/normalize.ts";
import { readCurrent, readDataset, TIMETABLE_DIR, type Current } from "../../src/core/timetable/store.ts";
import { correctDwell, replaceLines, type TagoEntry } from "../../src/core/timetable/tago.ts";
import { parseTransferCsv } from "../../src/core/timetable/transfer-csv.ts";

const [rawPath, transferPath, coordinatePath, tagoPath] = process.argv.slice(2);
const validAt = /timetable-(\d{4}-\d{2}-\d{2})\.json$/.exec(rawPath ?? "")?.[1];
if (!validAt || !transferPath || !coordinatePath || !tagoPath) throw new Error("시간표 원본(timetable-날짜.json), 환승 CSV, 좌표 CSV, TAGO 경로가 필요합니다");

const raw = readFileSync(rawPath), transferRaw = readFileSync(transferPath), tagoRaw = readFileSync(tagoPath);
const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const sources = [{ file: basename(rawPath), sha256: sha256(raw) }, { file: basename(transferPath), sha256: sha256(transferRaw) }, { file: basename(tagoPath), sha256: sha256(tagoRaw) }];

// 공식 역 시간표에 없는 4호선 심야 열차. 앞 열차가 끝난 뒤 차고 쪽으로 더 가는 짧은 열차들이다. 쓰면 막차를 늦게 안내할 수 있어 뺀다.
// 요일|번호|시발역|종착역. 시간표를 새로 받으면 scripts/eval/ghosts.ts로 다시 확인한다. (DECISIONS.md M4)
const UNCONFIRMED = new Set(["평일|4895|0433|0434", "주말|4897|0433|0434", "평일|4892|0419|0409", "주말|4892|0419|0409", "주말|4894|0411|0409", "주말|K7003|1759|1762", "주말|K7005|1759|1762", "주말|K7335|1751|1759",
  // 2호선 신정지선 00:01. 토요일에는 있지만 휴일에는 없다. 주말 시간표가 하나라 양쪽에 있는 열차만 쓴다.
  "주말|5907|0200|0247"]);
const all: RawRow[] = JSON.parse(raw.toString("utf8"));
// 9호선 주말 봉은사역 상행 급행 92대만 2분 선다고 적혀 있다. 다음 역까지 30초가 되어 불가능하고, 다른 봉은사 정차는 모두 30초다. 공식 출발 시각도 2분 이르다.
const LONG_BONGEUNSA = { lineNm: "9호선", wkndSe: "주말", stnNm: "봉은사", wrong: 120, right: 30 };
// 5호선 평일 5694는 공식 시간표에서 강동에 서지 않는다. 원본의 강동 정차 시간도 0초다. 도착 시각을 비워 지나가는 역으로 처리한다.
const passes = (r: RawRow) => r.lineNm === "5호선" && r.wkndSe === "평일" && r.trainno === "5694" && r.stnNm === "강동";
const rows = correctRowDwell(all, LONG_BONGEUNSA).map((r) => (passes(r) ? { ...r, trainArvlTm: null } : r)).filter((r) => !(["2호선", "4호선"].includes(r.lineNm) && UNCONFIRMED.has([r.wkndSe, r.trainno, r.dptreStnCd, r.arvlStnCd].join("|"))));
console.log("뺀 미확인 열차의 행", all.length - rows.length);
const decode = (b: Buffer) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("euc-kr", { fatal: true }).decode(b); } };
const transfers = parseTransferCsv(decode(transferRaw));
const coordinates = parseCoordinateCsv(decode(readFileSync(coordinatePath)));
const api = normalize(rows, { version: "", transfers }), report = api.report;
// 서울교통공사 API의 이 노선들은 옛 시간표라 TAGO로 바꾼다. (DECISIONS.md M4)
const REPLACED = ["1호선", "신분당선", "공항철도"];
const tago = (JSON.parse(tagoRaw.toString("utf8")) as (TagoEntry & { id: string })[]).filter((e) => REPLACED.includes(e.line) && /^MTR(KR1|S11|DXD|ARA)/.test(e.id));
if (new Set(tago.map((e) => e.line)).size !== REPLACED.length) throw new Error("TAGO 자료에 빠진 노선이 있습니다");
// 주말 부천역 용산행 급행만 90초 선다고 적혀 있다. 평일은 30초이고 다음 역까지 60초 더 걸려 합은 같다. 공식 출발 시각도 1분 이르다. (DECISIONS.md M4)
const SLOW_BUCHEON = { line: "1호선", name: "부천", day: "weekend", dest: "용산", wrong: 90, right: 30 } as const;
const { dataset, report: linked } = replaceLines(api.dataset, correctDwell(tago, SLOW_BUCHEON));
const next = { dataset, report };
// 원본이 같아도 처리 규칙이 바뀌면 버전이 달라지도록 완성된 내용으로 정한다.
const version = (dataset.version = `${validAt}-${sha256(Buffer.from(JSON.stringify(dataset))).slice(0, 8)}`);
if (new Set(dataset.trips.map((t) => t.id)).size !== dataset.trips.length) throw new Error("열차 ID가 겹칩니다");

console.log(`버전 ${version}: 역(노선별) ${dataset.stops.length}, 열차 ${dataset.trips.length}, 이어 달리는 열차 ${report.joined}쌍, 버린 엉뚱한 행 ${report.strayRows}`);
console.table(Object.fromEntries(Object.entries(report.total).map(([l, n]) => [l, { 전체: n, 한역뿐: 0, 순서: 0, 공백: 0, 드문연결: 0, ...Object.fromEntries(Object.entries(report.dropped[l] ?? {}).map(([k, v]) => [{ single: "한역뿐", order: "순서", gap: "공백", rare: "드문연결" }[k], v])) }])));

console.log("TAGO로 바꾼 노선", linked);
for (const [line, r] of Object.entries(linked)) if (r.broken > r.trains * 0.05) throw new Error(`${line}: 이어지지 않은 열차가 너무 많습니다`);

if (existsSync(join(TIMETABLE_DIR, "current.json"))) {
  const current = readCurrent();
  const problems = compareWithPrevious({ dataset: readDataset(), report: current.report }, next);
  if (problems.length) {
    console.error(`새 시간표를 쓰지 않습니다. 이전 버전 ${current.version}을 유지합니다.\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
}
mkdirSync(TIMETABLE_DIR, { recursive: true });
const file = `${version}.json.gz`;
const packed = gzipSync(JSON.stringify(dataset), { level: 9 });
writeFileSync(join(TIMETABLE_DIR, file), packed);
writeFileSync(join(TIMETABLE_DIR, "stations.json"), "[\n" + buildCatalog(dataset, rows.filter((r) => dataset.stops.every((s) => s.id !== r.stnCd)), coordinates).map((s) => JSON.stringify(s)).join(",\n") + "\n]\n");
const current: Current = { version, file, validAt, sources, report, linked };
writeFileSync(join(TIMETABLE_DIR, "current.json"), JSON.stringify(current, null, 2) + "\n");
console.log(`저장: ${file} (${(packed.length / 1e6).toFixed(1)}MB)`);
