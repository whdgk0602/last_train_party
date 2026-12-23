import { stationOf } from "./normalize.ts";
import type { OfficialTransfer } from "./types.ts";

const HEADER = "연번,호선,환승역명,환승노선,환승거리,환승소요시간";
/** 파일에 한 번씩만 나오는 옛 이름: 수서(국철), 석계(경원선) */
const OLD_NAMES: Record<string, string> = { 국철: "수인분당선", 경원선: "1호선" };

/** 서울교통공사 환승역거리 소요시간 파일 */
export function parseTransferCsv(text: string): OfficialTransfer[] {
  const [header, ...lines] = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  if (header !== HEADER) throw new Error(`환승 파일 형식이 바뀌었습니다: ${header}`);
  return lines.map((line) => {
    const [, from, station, to, , time] = line.split(",");
    const m = /^(\d{2}):(\d{2})$/.exec(time ?? "");
    if (!m) throw new Error(`환승 시간을 읽을 수 없습니다: ${line}`);
    return { station: stationOf(station), from: `${from}호선`, to: OLD_NAMES[to] ?? to, sec: Number(m[1]) * 60 + Number(m[2]) };
  });
}
