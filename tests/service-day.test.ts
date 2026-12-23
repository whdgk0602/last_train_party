import { describe, expect, test } from "vitest";
import { dayTypeOf, serviceDateOf, toKoreanDateTime } from "../src/core/service-day/service-day.ts";

describe("운행일", () => {
  test("토요일 00:30은 금요일 운행일이다", () => {
    expect(serviceDateOf(new Date("2026-12-26T00:30:00+09:00"))).toBe("2026-12-25");
  });
  test("04:00 직전까지는 전날, 04:00부터는 당일이다", () => {
    expect(serviceDateOf(new Date("2026-12-24T03:59:59+09:00"))).toBe("2026-12-23");
    expect(serviceDateOf(new Date("2026-12-24T04:00:00+09:00"))).toBe("2026-12-24");
  });
  test("연도가 바뀌는 밤도 전날 운행일이다", () => {
    expect(serviceDateOf(new Date("2027-01-01T00:10:00+09:00"))).toBe("2026-12-31");
  });
  test("24:20은 다음 날 00:20으로 보여준다", () => {
    expect(toKoreanDateTime("2026-12-31", 24 * 3600 + 20 * 60)).toEqual({ date: "2027-01-01", time: "00:20" });
  });
});

describe("시간표 구분", () => {
  test.each([
    ["2026-12-23", "weekday"], ["2026-12-26", "weekend"], ["2026-12-27", "weekend"],
    ["2026-12-25", "weekend"], // 금요일 성탄절
    ["2027-02-09", "weekend"], // 설날 대체공휴일
    ["2027-05-03", "weekend"], // 노동절 대체공휴일
    ["2027-07-19", "weekend"], // 제헌절 대체공휴일
    ["2027-06-07", "weekday"], // 현충일은 대체공휴일이 없다
  ])("%s → %s", (date, expected) => expect(dayTypeOf(date)).toBe(expected));
  test("공휴일 목록이 없는 해의 평일은 알 수 없다", () => {
    expect(dayTypeOf("2028-03-02")).toBeUndefined();
    expect(dayTypeOf("2028-03-04")).toBe("weekend");
  });
  test("없는 날짜는 거부한다", () => {
    expect(() => dayTypeOf("2027-02-30")).toThrow();
  });
});
