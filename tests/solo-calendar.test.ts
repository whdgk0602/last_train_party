import { expect, test } from "vitest";
import { GET } from "../src/app/api/calendar/solo/route.ts";

const get = (query: string) => GET(new Request(`http://localhost/api/calendar/solo?${query}`));
test("혼자 쓰기: 날짜와 나갈 시각만으로 일정을 만든다", async () => {
  const res = await get("date=2026-12-25&at=86820"); // 다음 날 00:07
  expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
  expect(res.headers.get("cache-control")).toBe("no-store");
  const text = await res.text();
  expect(text).toContain("DTSTART:20261225T150700Z\r\n");
  expect(text).toContain("SUMMARY:막차모임 나갈 시각\r\n");
});
test("혼자 쓰기: 잘못된 날짜나 시각은 거절한다", async () => {
  for (const q of ["", "date=2026-12-25", "date=2026-13-40&at=80000", "date=2026-12-25&at=", "date=2026-12-25&at=1e4", "date=2026-12-25&at=-1", "date=2026-12-25&at=100800", "date=x%0D%0AATTENDEE:a&at=80000"]) expect((await get(q)).status, q).toBe(400);
});
