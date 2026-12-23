import { expect, test } from "vitest";
import { leaveEvent } from "../src/core/calendar/ics.ts";

const make = (title: string, leaveAtSec = (24 * 60 + 7) * 60) => leaveEvent({ uid: "abc", title, serviceDate: "2026-12-25", leaveAtSec, now: new Date("2026-12-25T12:00:00Z") });
test("자정이 지난 나갈 시각을 실제 날짜로 넣는다", () => {
  const ics = make("송년회");
  expect(ics).toContain("DTSTART:20261225T150700Z\r\n"); // 한국 시각 12월 26일 00:07
  expect(ics).toContain("SUMMARY:송년회 나갈 시각\r\n");
  expect(ics).toContain("TRIGGER:-PT10M\r\n");
  expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
  expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
});
test("특수 문자와 줄바꿈으로 일정 내용을 바꿀 수 없다", () => {
  const ics = make("a,b;c\\d\r\nATTENDEE:x");
  expect(ics).toContain("SUMMARY:a\\,b\\;c\\\\d\\nATTENDEE:x 나갈 시각");
  expect(ics).not.toMatch(/^ATTENDEE/m);
});
test("한 줄은 75바이트를 넘지 않고 글자를 쪼개지 않는다", () => {
  const ics = make("가".repeat(30));
  for (const line of ics.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  expect(ics.replace(/\r\n /g, "")).toContain("가".repeat(30));
});
