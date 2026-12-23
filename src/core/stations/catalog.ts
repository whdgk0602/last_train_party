import type { ServiceDay } from "../service-day/service-day.ts";
import type { Dataset } from "../timetable/types.ts";

export interface Station {
  id: string;
  /** 노선마다 이름이 다르면 여러 개다. */
  names: string[];
  lines: string[];
  /** 그 요일에 유효한 시간표가 없는 노선 */
  missing: Record<ServiceDay, string[]>;
  unsupported?: true;
  lat?: number; lng?: number;
}
export interface Coordinate { name: string; lat: number; lng: number }

export function buildCatalog(data: Dataset, raw: { lineNm: string; stnNm: string | null }[], coordinates: Coordinate[]): Station[] {
  const served = { weekday: new Set<number>(), weekend: new Set<number>() };
  for (const t of data.trips) for (const [s] of t.stops) served[t.day].add(s);
  const place = new Map(coordinates.map((c) => [c.name, c]));
  const stations = new Map<string, Station>();
  data.stops.forEach((stop, i) => {
    let s = stations.get(stop.station);
    if (!s) stations.set(stop.station, (s = { id: stop.station, names: [], lines: [], missing: { weekday: [], weekend: [] } }));
    if (!s.names.includes(stop.name)) s.names.push(stop.name);
    s.lines.push(stop.line);
    for (const day of ["weekday", "weekend"] as const) if (!served[day].has(i)) s.missing[day].push(stop.line);
    const p = place.get(stop.name);
    if (p) { s.lat = p.lat; s.lng = p.lng; }
  });
  const known = new Set([...stations.values()].flatMap((s) => s.names));
  for (const { lineNm, stnNm } of raw) {
    if (!stnNm || known.has(stnNm) || known.has(stnNm.replace(/역$/, ""))) continue; // 원본에 "서울역역"이 있다
    let s = stations.get(stnNm);
    if (!s) stations.set(stnNm, (s = { id: stnNm, names: [stnNm], lines: [], unsupported: true, missing: { weekday: [], weekend: [] } }));
    if (!s.lines.includes(lineNm)) s.lines.push(lineNm);
  }
  const list = [...stations.values()];
  for (const s of list) { s.lines.sort(); s.names.sort((a, b) => Number(b === s.id) - Number(a === s.id)); s.missing.weekday.sort(); s.missing.weekend.sort(); }
  return list.sort((a, b) => a.id.localeCompare(b.id, "ko"));
}

/** 좌표 파일(2025-08-14)에 남아 있는 옛 이름 */
const RENAMED: Record<string, string> = { 서울: "서울역", 당고개: "불암산", 뚝섬유원지: "자양" };

/** 서울교통공사 1~8호선 역사 좌표 파일. 역 번호는 시간표와 어긋난 곳이 있어 이름으로만 맞춘다. */
export function parseCoordinateCsv(text: string): Coordinate[] {
  const [header, ...lines] = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  if (!header.startsWith("연번,호선,고유역번호(외부역코드),역명,위도,경도")) throw new Error(`좌표 파일 형식이 바뀌었습니다: ${header}`);
  return lines.map((line) => {
    const c = line.split(","), lat = Number(c[4]), lng = Number(c[5]);
    if (!(lat > 36 && lat < 39 && lng > 126 && lng < 128)) throw new Error(`좌표가 이상합니다: ${line}`);
    return { name: RENAMED[c[3]] ?? c[3], lat, lng };
  });
}
