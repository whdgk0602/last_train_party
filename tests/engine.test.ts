import { describe, expect, test } from "vitest";
import { createPlanner } from "../src/core/routing/last-train.ts";
import type { OfficialTransfer } from "../src/core/timetable/types.ts";
import { at, build } from "./helpers.ts";

const WEEKDAY = "2026-12-23", SATURDAY = "2026-12-26";
type Trips = Parameters<typeof build>[0];
const plan = (trips: Trips, from: string, to: string, transfers: OfficialTransfer[] = [], date = WEEKDAY) => createPlanner(build(trips, transfers))(from, to, date);
const ok = (r: ReturnType<typeof plan>) => { if (r.status !== "ok") throw new Error(`계산 불가: ${r.reason}`); return r; };
const ids = (j?: { legs: { tripId: string }[] }) => j?.legs.map((l) => l.tripId);

describe("막차", () => {
  test("환승 없이 가장 늦은 열차를 고른다", () => {
    const r = ok(plan([{ line: "빨강", id: "R1", path: "가 23:00, 나 23:05" }, { line: "빨강", id: "R2", path: "가 23:20, 나 23:25" }], "가", "나"));
    expect(r.journey.legs).toEqual([expect.objectContaining({ tripId: "R2", lineId: "빨강", departureSec: at("23:20"), arrivalSec: at("23:25") })]);
    expect(r.journey.transfers).toEqual([]);
    expect(r.journey.minTransferSlackSec).toBeUndefined();
  });
  test("역의 마지막 열차라도 집까지 가지 않으면 고르지 않는다", () => {
    const r = ok(plan([{ line: "빨강", id: "R1", path: "가 23:00, 나 23:05, 다 23:10" }, { line: "빨강", id: "R2", path: "가 23:30, 나 23:35" }], "가", "다"));
    expect(ids(r.journey)).toEqual(["R1"]);
  });
  test("환승 시간을 못 지키는 늦은 열차는 고르지 않는다", () => {
    const official = [{ station: "나", from: "빨강", to: "파랑", sec: 100 }]; // 190초 적용
    const r = ok(plan([
      { line: "빨강", id: "R1", path: "가 23:00, 나 23:05" }, { line: "빨강", id: "R2", path: "가 23:02, 나 23:07" },
      { line: "파랑", id: "B1", path: "나 23:10, 다 23:15" },
    ], "가", "다", official));
    expect(ids(r.journey)).toEqual(["R1", "B1"]);
    expect(r.journey.transfers).toEqual([{ fromStopId: "빨강:나", toStopId: "파랑:나", officialSec: 100, appliedSec: 190, estimated: false }]);
    expect(r.journey.minTransferSlackSec).toBe(110);
  });
  test("환승 여유가 정확히 0초면 탈 수 있다", () => {
    const r = ok(plan([{ line: "빨강", id: "R1", path: "가 23:00, 나 23:05" }, { line: "파랑", id: "B1", path: "나 23:13, 다 23:15" }], "가", "다"));
    expect(r.journey.minTransferSlackSec).toBe(0);
    expect(r.warnings).toContain("estimated_transfer");
  });
  test("두 번 환승한다", () => {
    const r = ok(plan([
      { line: "빨강", id: "R1", path: "가 23:00, 나 23:05" }, { line: "파랑", id: "B1", path: "나 23:20, 다 23:25" }, { line: "초록", id: "G1", path: "다 23:40, 라 23:45" },
    ], "가", "라"));
    expect(ids(r.journey)).toEqual(["R1", "B1", "G1"]);
  });
  test("같은 노선의 중간 종착 열차에서 다음 열차로 갈아탄다", () => {
    const r = ok(plan([{ line: "빨강", id: "R1", path: "가 23:00, 나 23:05" }, { line: "빨강", id: "R2", path: "나 23:07, 다 23:10" }], "가", "다"));
    expect(ids(r.journey)).toEqual(["R1", "R2"]);
  });
  test("순환선에서 같은 역에 두 번 서도 늦은 쪽에서 탄다", () => {
    const r = ok(plan([{ line: "순환", id: "L", path: "가 22:00, 나 22:10, 다 22:20, 가 22:30, 나 22:40" }], "가", "나"));
    expect(r.journey.legs[0].departureSec).toBe(at("22:30"));
  });
  test("지선에서 반대 가지로 갈 때는 갈림역에서 갈아탄다", () => {
    const r = ok(plan([{ line: "빨강", id: "X", path: "가 23:00, 나 23:05, 다 23:10" }, { line: "빨강", id: "Y", path: "라 23:12, 나 23:20, 다 23:25, 마 23:30" }, { line: "빨강", id: "Z", path: "나 23:08, 라 23:13" }], "가", "라"));
    expect(ids(r.journey)).toEqual(["X", "Z"]);
  });
  test("자정을 넘겨 이어진다", () => {
    const r = ok(plan([{ line: "빨강", id: "R1", path: "가 23:55, 나 24:05" }, { line: "파랑", id: "B1", path: "나 24:20, 다 24:30" }], "가", "다"));
    expect(r.journey.legs[1].arrivalSec).toBe(at("24:30"));
  });
  test("평일과 주말 시간표를 구분한다", () => {
    const trips: Trips = [{ line: "빨강", id: "D", path: "가 23:50, 나 23:55" }, { line: "빨강", id: "E", day: "weekend", path: "가 23:10, 나 23:15" }];
    expect(ids(ok(plan(trips, "가", "나")).journey)).toEqual(["D"]);
    expect(ids(ok(plan(trips, "가", "나", [], SATURDAY)).journey)).toEqual(["E"]);
  });
});

describe("출발 시각이 같을 때", () => {
  test("환승이 적은 경로를 고른다", () => {
    const r = ok(plan([
      { line: "빨강", id: "R", path: "가 23:00, 나 23:05, 다 23:40" }, { line: "파랑", id: "B", path: "나 23:15, 다 23:20" },
    ], "가", "다"));
    expect(ids(r.journey)).toEqual(["R"]);
  });
  test("환승 횟수가 같으면 여유가 큰 경로를 고른다", () => {
    const r = ok(plan([
      { line: "빨강", id: "R", path: "가 23:00, 나 23:05, 다 23:06" },
      { line: "파랑", id: "B", path: "나 23:14, 라 23:20" }, { line: "초록", id: "G", path: "다 23:30, 라 23:35" },
    ], "가", "라"));
    expect(ids(r.journey)).toEqual(["R", "G"]);
  });
  test("여유까지 같으면 일찍 도착하는 경로를 고른다", () => {
    const r = ok(plan([
      { line: "빨강", id: "R", path: "가 23:00, 나 23:05" }, { line: "파랑", id: "B1", path: "나 23:15, 라 23:30" }, { line: "파랑", id: "B2", path: "나 23:15, 라 23:20" },
    ], "가", "라"));
    expect(ids(r.journey)).toEqual(["R", "B2"]);
  });
});

describe("한 편 이른 경로", () => {
  test("같은 막차로 합류하는 경로는 대안이 아니다", () => {
    const r = ok(plan([
      { line: "빨강", id: "R1", path: "가 22:30, 나 22:35" }, { line: "빨강", id: "R2", path: "가 22:50, 나 22:55" }, { line: "빨강", id: "R3", path: "가 23:00, 나 23:05" },
      { line: "파랑", id: "B1", path: "나 22:45, 다 22:50" }, { line: "파랑", id: "B2", path: "나 23:20, 다 23:25" },
    ], "가", "다"));
    expect(ids(r.journey)).toEqual(["R3", "B2"]);
    expect(ids(r.earlierJourney)).toEqual(["R1", "B1"]);
  });
  test("먼저 떠나도 늦게 도착하면 대안이 아니다", () => {
    const r = ok(plan([{ line: "빨강", id: "느림", path: "가 22:50, 나 23:30" }, { line: "빨강", id: "빠름", path: "가 23:00, 나 23:10" }], "가", "나"));
    expect(r.earlierJourney).toBeUndefined();
  });
});

describe("계산하지 않는 경우", () => {
  const trips: Trips = [{ line: "빨강", id: "R", path: "가 23:00, 나 23:05" }, { line: "파랑", id: "B", path: "다 23:00, 라 23:05" }];
  test("같은 역", () => expect(plan(trips, "가", "가")).toMatchObject({ status: "unavailable", reason: "same_station" }));
  test("경로 없음", () => expect(plan(trips, "가", "라")).toMatchObject({ status: "unavailable", reason: "no_route" }));
  test("그날 시간표가 없는 역", () => expect(plan(trips, "가", "나", [], SATURDAY)).toMatchObject({ status: "unavailable", reason: "data_problem" }));
  test("공휴일을 알 수 없는 날짜", () => expect(plan(trips, "가", "나", [], "2028-03-02")).toMatchObject({ status: "unavailable", reason: "data_problem" }));
  test("모르는 역은 오류다", () => expect(() => plan(trips, "가", "없음")).toThrow("없음"));
  test("역의 일부 노선만 그날 자료가 없으면 알린다", () => {
    const r = ok(plan([...trips, { line: "빨강", id: "W", day: "weekend", path: "가 22:00, 나 22:05" }, { line: "초록", id: "G", path: "나 23:00, 마 23:05" }], "가", "나", [], SATURDAY));
    expect(r.warnings).toContain("home_partial_data");
  });
});
