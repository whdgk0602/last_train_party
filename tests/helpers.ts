import type { Dataset, OfficialTransfer, Stop, Trip } from "../src/core/timetable/types.ts";
import type { ServiceDay } from "../src/core/service-day/service-day.ts";

/** "23:50" → 초. 24시 이후도 그대로 쓴다. */
export const at = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 3600 + m * 60; };

/**
 * 손으로 만드는 작은 시간표. 역은 한 글자, 정차 시각은 도착=출발이다.
 * trip("빨강", "R1", "가 23:00, 나 23:05")
 */
export function build(trips: { line: string; id: string; day?: ServiceDay; path: string }[], transfers: OfficialTransfer[] = []): Dataset {
  const stops: Stop[] = [];
  const indexOf = (line: string, station: string) => {
    const id = `${line}:${station}`;
    const i = stops.findIndex((s) => s.id === id);
    return i >= 0 ? i : stops.push({ id, line, name: station, station }) - 1;
  };
  return {
    version: "test", transfers,
    trips: trips.map(({ line, id, day = "weekday", path }): Trip => ({
      id, line, day, parts: [{ from: 0, trainNo: id, dest: path.trim().split(/,\s*/).at(-1)!.split(" ")[0] }],
      stops: path.split(/,\s*/).map((p) => { const [s, t] = p.split(" "); return [indexOf(line, s), at(t), at(t)]; }),
    })),
    stops,
  };
}
