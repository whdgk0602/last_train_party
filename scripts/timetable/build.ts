// 수집한 원본을 정규화·검증해 data/timetable에 저장한다.
// 실행: node scripts/timetable/build.ts data/raw/timetable-2026-12-23.json data/raw/seoulmetro-transfer.csv data/raw/seoulmetro-coordinates.csv
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";
import { buildCatalog, parseCoordinateCsv } from "../../src/core/stations/catalog.ts";
import { compareWithPrevious, normalize, type RawRow } from "../../src/core/timetable/normalize.ts";
import { readCurrent, readDataset, TIMETABLE_DIR, type Current } from "../../src/core/timetable/store.ts";
import { parseTransferCsv } from "../../src/core/timetable/transfer-csv.ts";

const [rawPath, transferPath, coordinatePath] = process.argv.slice(2);
const validAt = /timetable-(\d{4}-\d{2}-\d{2})\.json$/.exec(rawPath ?? "")?.[1];
if (!validAt || !transferPath || !coordinatePath) throw new Error("시간표 원본(timetable-날짜.json), 환승 CSV, 좌표 CSV 경로가 필요합니다");

const raw = readFileSync(rawPath), transferRaw = readFileSync(transferPath);
const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const sources = [{ file: basename(rawPath), sha256: sha256(raw) }, { file: basename(transferPath), sha256: sha256(transferRaw) }];
const version = `${validAt}-${createHash("sha256").update(sources.map((s) => s.sha256).join()).digest("hex").slice(0, 8)}`;

const rows: RawRow[] = JSON.parse(raw.toString("utf8"));
const decode = (b: Buffer) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("euc-kr", { fatal: true }).decode(b); } };
const transfers = parseTransferCsv(decode(transferRaw));
const coordinates = parseCoordinateCsv(decode(readFileSync(coordinatePath)));
const next = normalize(rows, { version, transfers });
const { dataset, report } = next;

console.log(`버전 ${version}: 역(노선별) ${dataset.stops.length}, 열차 ${dataset.trips.length}, 이어 달리는 열차 ${report.joined}쌍, 버린 엉뚱한 행 ${report.strayRows}`);
console.table(Object.fromEntries(Object.entries(report.total).map(([l, n]) => [l, { 전체: n, 한역뿐: 0, 순서: 0, 공백: 0, 드문연결: 0, ...Object.fromEntries(Object.entries(report.dropped[l] ?? {}).map(([k, v]) => [{ single: "한역뿐", order: "순서", gap: "공백", rare: "드문연결" }[k], v])) }])));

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
writeFileSync(join(TIMETABLE_DIR, "stations.json"), "[\n" + buildCatalog(dataset, rows, coordinates).map((s) => JSON.stringify(s)).join(",\n") + "\n]\n");
const current: Current = { version, file, validAt, sources, report };
writeFileSync(join(TIMETABLE_DIR, "current.json"), JSON.stringify(current, null, 2) + "\n");
console.log(`저장: ${file} (${(packed.length / 1e6).toFixed(1)}MB)`);
