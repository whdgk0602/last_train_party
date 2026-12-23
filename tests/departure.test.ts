import { describe, expect, test } from "vitest";
import { fromManual, fromTimetable, serviceSecondsAt, statusOf } from "../src/core/departure/departure.ts";

const at = (h: number, m: number, s = 0) => h * 3600 + m * 60 + s;

describe("나갈 시각", () => {
  test("기획서 예: 23:45 열차, 도보 10분, 여유 10분", () => {
    expect(fromTimetable(at(23, 45), 10, 10)).toEqual({ source: "timetable", hardDeadlineSec: at(23, 32), leaveAtSec: at(23, 22) });
  });
  test("나갈 시각은 분 단위로 내리고 한계 시각은 그대로 둔다", () => {
    expect(fromTimetable(at(23, 45, 50), 10, 10)).toMatchObject({ hardDeadlineSec: at(23, 32, 50), leaveAtSec: at(23, 22) });
  });
  test("직접 입력한 00:20은 그날 밤 자정 이후다", () => {
    expect(fromManual("00:20")).toEqual({ source: "manual", leaveAtSec: at(24, 20) });
    expect(fromManual("23:10")).toEqual({ source: "manual", leaveAtSec: at(23, 10) });
    expect(fromManual("")).toBeUndefined();
    expect(fromManual("25:00")).toBeUndefined();
  });
});

describe("운행일 기준 현재 초", () => {
  test("자정을 넘겨도 이어서 센다", () => {
    expect(serviceSecondsAt(new Date("2026-12-24T00:20:00+09:00"), "2026-12-23")).toBe(at(24, 20));
    expect(serviceSecondsAt(new Date("2026-12-23T23:00:00+09:00"), "2026-12-23")).toBe(at(23, 0));
  });
});

describe("상태", () => {
  const d = fromTimetable(at(23, 45), 10, 10); // 나갈 시각 23:22, 한계 23:32
  test.each([
    [at(22, 51, 59), "relaxed"], [at(22, 52), "prepare"], [at(23, 21, 59), "prepare"],
    [at(23, 22), "leave_now"], [at(23, 31, 59), "leave_now"], [at(23, 32), "missed"],
  ])("%i초 → %s", (now, s) => expect(statusOf(d, now, false)).toBe(s));
  test("출발했으면 다른 상태보다 우선한다", () => expect(statusOf(d, at(23, 50), true)).toBe("departed"));
  test("직접 입력은 30분 뒤부터 지난 시각이다", () => {
    const m = fromManual("23:00")!;
    expect(statusOf(m, at(23, 29, 59), false)).toBe("leave_now");
    expect(statusOf(m, at(23, 30), false)).toBe("passed");
  });
  test("시각을 모르면 계산할 수 없음이다", () => expect(statusOf(undefined, at(23, 0), false)).toBe("unavailable"));
});
