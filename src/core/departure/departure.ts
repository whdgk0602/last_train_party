export type Departure =
  | { source: "timetable"; leaveAtSec: number; hardDeadlineSec: number }
  | { source: "manual"; leaveAtSec: number };
export type Status = "relaxed" | "prepare" | "leave_now" | "missed" | "passed" | "departed" | "unavailable";

/** 개찰구에서 승강장까지. 측정값이 아닌 가정이라 화면에 표시한다. */
export const ENTRY_MINUTES = 3;
const PREPARE_SEC = 30 * 60;
const MANUAL_PASSED_SEC = 30 * 60;

export function fromTimetable(firstTrainSec: number, walkMinutes: number, bufferMinutes: number): Departure {
  const hardDeadlineSec = firstTrainSec - (walkMinutes + ENTRY_MINUTES) * 60;
  return { source: "timetable", hardDeadlineSec, leaveAtSec: Math.floor((hardDeadlineSec - bufferMinutes * 60) / 60) * 60 };
}

/** "HH:MM". 04시 전은 그날 밤 자정 이후로 본다. */
export function fromManual(time: string): Departure | undefined {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!m) return undefined;
  const h = Number(m[1]);
  return { source: "manual", leaveAtSec: ((h < 4 ? h + 24 : h) * 60 + Number(m[2])) * 60 };
}

export const serviceSecondsAt = (now: Date, serviceDate: string) =>
  Math.floor((now.getTime() - Date.parse(`${serviceDate}T00:00:00+09:00`)) / 1000);

export function statusOf(d: Departure | undefined, nowSec: number, departed: boolean): Status {
  if (departed) return "departed";
  if (!d) return "unavailable";
  if (d.source === "timetable" && nowSec >= d.hardDeadlineSec) return "missed";
  if (d.source === "manual" && nowSec >= d.leaveAtSec + MANUAL_PASSED_SEC) return "passed";
  if (nowSec >= d.leaveAtSec) return "leave_now";
  return d.leaveAtSec - nowSec <= PREPARE_SEC ? "prepare" : "relaxed";
}
