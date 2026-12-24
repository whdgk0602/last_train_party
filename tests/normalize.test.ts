import { describe, expect, test } from "vitest";
import { compareWithPrevious, correctRowDwell, normalize, parseTime, type RawRow } from "../src/core/timetable/normalize.ts";

type Stop = [code: string, name: string, arr: string | null, dep: string | null];
const train = (trainno: string, stops: Stop[], o: Partial<RawRow> = {}): RawRow[] => {
  const first = stops[0], last = stops.at(-1)!;
  return stops.map(([stnCd, stnNm, trainArvlTm, trainDptreTm]) => ({
    lineNm: "8호선", wkndSe: "평일", upbdnbSe: "하행", trainno, stnCd, stnNm, trainArvlTm, trainDptreTm, etrnYn: "N",
    dptreStnCd: first[0], arvlStnCd: last[0], lnkgTrainno: "", vldBgngDt: "2025-05-01 05:00:00", ...o,
  }));
};
const A: Stop = ["a", "가", null, "23:50:00"], B: Stop = ["b", "나", "23:52:00", "23:52:30"], C: Stop = ["c", "다", "23:55:00", null];
// 드문 연결로 버려지지 않도록 같은 모양의 열차를 여러 대 만든다.
const many = (n: number, stops: Stop[], o: Partial<RawRow> = {}) => Array.from({ length: n }, (_, i) => train(`T${i}`, stops, o)).flat();
const run = (rows: RawRow[]) => normalize(rows, { version: "t", minPairCount: 4 });
const names = (d: ReturnType<typeof run>, i = 0) => d.dataset.trips[i].stops.map((s) => d.dataset.stops[s[0]].name).join("");

describe("시각", () => {
  test("00:07과 24:07은 같은 시각이다", () => {
    expect(parseTime("00:07:00")).toBe(86820);
    expect(parseTime("24:07:00")).toBe(86820);
    expect(parseTime(null)).toBeUndefined();
    expect(parseTime("05:00:00")).toBe(18000);
  });
});

describe("잘못 적힌 정차 시간", () => {
  const fix = { lineNm: "8호선", wkndSe: "주말", stnNm: "나", wrong: 120, right: 30 };
  const dep = (stop: Stop, o: Partial<RawRow> = {}) => correctRowDwell(train("E1", [A, stop, C], { wkndSe: "주말", ...o }), fix)[1].trainDptreTm;
  test("정한 노선·요일·역에서 그 시간 이상 설 때만 출발을 당긴다", () => {
    expect(dep(["b", "나", "23:08:05", "23:10:05"])).toBe("23:08:35"); expect(dep(["b", "나", "23:59:45", "24:01:50"])).toBe("24:00:15");
    expect(dep(["b", "나", "23:08:05", "23:08:35"])).toBe("23:08:35"); expect(dep(["b", "나", null, "23:10:05"])).toBe("23:10:05");
    expect(dep(["b", "나", "23:08:05", "23:10:05"], { wkndSe: "평일" })).toBe("23:10:05"); expect(dep(["x", "라", "23:08:05", "23:10:05"])).toBe("23:10:05");
  });
});

describe("열차 복원", () => {
  test("순서가 섞인 행을 시각순으로 묶는다", () => {
    const d = run(many(4, [A, B, C]).reverse());
    expect(d.dataset.trips).toHaveLength(4);
    expect(names(d)).toBe("가나다");
    expect(d.dataset.trips[0].stops[1].slice(1)).toEqual([86320 - 400, 85950]);
    expect(d.dataset.trips[0].day).toBe("weekday");
  });
  test("표기된 종착역보다 먼저 끝나는 열차는 실제로 끝나는 역을 행선지로 쓴다", () => {
    const far = many(4, [A, B, C, ["d", "라", "23:59:00", null]]);
    const early = many(4, [A, B, C], { arvlStnCd: "d", dptreStnCd: "a", upbdnbSe: "상행" });
    const dests = run([...far, ...early]).dataset.trips.map((t) => t.parts[0].dest);
    expect(dests.filter((d) => d === "다")).toHaveLength(4); expect(dests.filter((d) => d === "라")).toHaveLength(4);
  });
  test("종착역 행만 빠졌으면(마지막 역에 출발 시각이 있으면) 표기된 종착역을 그대로 쓴다", () => {
    const far = many(4, [A, B, ["c", "다", "23:55:00", "23:55:30"], ["d", "라", "23:59:00", null]]);
    const cut = many(4, [A, B, ["c", "다", "23:55:00", "23:55:30"]], { arvlStnCd: "d", dptreStnCd: "a", upbdnbSe: "상행" });
    expect(new Set(run([...far, ...cut]).dataset.trips.map((t) => t.parts[0].dest))).toEqual(new Set(["라"]));
  });
  test("원본에 남은 옛 역 이름을 지금 이름으로 바꾼다", () => {
    const old: Stop = ["b", "서구청", "23:52:00", "23:52:30"];
    expect(names(run(many(4, [A, old, C], { lineNm: "인천2호선" })))).toBe("가서해구청다");
  });
  test("중간에 도착 시각이 없는 역은 서지 않고 지나가는 역이라 뺀다", () => {
    const pass: Stop = ["b", "나", null, "23:52:00"];
    expect(names(run(many(4, [A, pass, C])))).toBe("가다");
  });
  test("표기된 종착역에 도착 시각이 없으면 지나가는 역이 아니라 끝나는 역이다", () => {
    expect(names(run(many(4, [A, B, ["c", "다", null, "23:55:00"]])))).toBe("가나다");
  });
  test("도착 시각만 크게 틀린 역은 출발 시각을 도착으로 쓴다", () => {
    // 인천2호선 검암역 평일은 도착이 출발보다 35분 이르게 적혀 있다.
    const d = run(many(4, [A, ["b", "나", "23:17:00", "23:52:30"], C]));
    expect(names(d)).toBe("가나다"); expect(d.dataset.trips[0].stops[1].slice(1)).toEqual([85950, 85950]); expect(d.report.strayRows).toBe(0);
  });
  test("드문 급행이라도 지나가는 길이 흔하면 버리지 않는다", () => {
    const express = train("E1", [A, ["b", "나", null, "23:52:00"], C]);
    expect(run([...many(4, [A, B, C]), ...express]).dataset.trips.map((t) => t.stops.length).sort()).toEqual([2, 3, 3, 3, 3]);
  });
  test("마지막 행이 지나가는 역이면 표기된 종착역을 그대로 쓴다", () => {
    const D: Stop = ["d", "라", "23:59:00", null];
    const cut = many(4, [A, ["b", "나", "23:52:00", null], ["c", "다", null, "23:55:00"]], { arvlStnCd: "d", upbdnbSe: "상행" });
    const trips = run([...many(4, [A, B, C, D]), ...cut]).dataset.trips;
    expect(new Set(trips.map((t) => t.parts[0].dest))).toEqual(new Set(["라"])); expect(new Set(trips.map((t) => t.stops.length))).toEqual(new Set([4, 2]));
  });
  test("똑같은 행은 한 번만 쓴다", () => {
    const rows = many(4, [A, B, C]);
    expect(names(run([...rows, ...rows]))).toBe("가나다");
  });
  test("지원하지 않는 노선과 역 정보가 없는 행은 쓰지 않는다", () => {
    const d = run([...many(4, [A, B, C]), ...many(4, [A, B, C], { lineNm: "경의선" }), ...many(4, [A, B, C], { stnCd: "", lineNm: "7호선" })]);
    expect(new Set(d.dataset.trips.map((t) => t.line))).toEqual(new Set(["8호선"]));
  });
  test("열차 번호가 같아도 출발·종착역이 다르면 다른 열차다", () => {
    const other: Stop[] = [["x", "하", null, "23:50:00"], ["y", "파", "23:53:00", null]];
    const d = run([...many(4, [A, B, C]), ...many(4, other)]);
    expect(d.dataset.trips).toHaveLength(8);
  });
  test("순환 열차는 같은 역에 두 번 선다", () => {
    const loop: Stop[] = [A, B, C, ["a", "가", "23:58:00", null]];
    expect(names(run(many(4, loop)))).toBe("가나다가");
  });
  test("출발역보다 이르거나 종착역보다 늦은 엉뚱한 행은 버린다", () => {
    const o = { dptreStnCd: "a", arvlStnCd: "c" };
    const stray = Array.from({ length: 4 }, (_, i) => train(`T${i}`, [["g", "검암", "23:30:00", "23:30:30"]], o)).flat();
    const late = Array.from({ length: 4 }, (_, i) => train(`T${i}`, [["g", "검암", "24:30:00", "24:30:30"]], o)).flat();
    const d = run([...many(4, [A, B, C]), ...stray, ...late]);
    expect(names(d)).toBe("가나다");
    expect(d.report.strayRows).toBe(8);
  });
  test("종착역 행만 없으면 남은 구간을 쓴다", () => {
    expect(names(run(many(4, [A, B], { arvlStnCd: "c" })))).toBe("가나");
  });
  test("시각이 역전되거나 15분 넘게 비거나 드문 연결이 있으면 버린다", () => {
    const back = train("BAD1", [A, ["b", "나", "23:52:00", "23:56:00"], C]);
    const gap = train("BAD2", [A, B, ["c", "다", "24:20:00", null]]);
    const skip = train("BAD3", [A, C]);
    const d = run([...many(4, [A, B, C]), ...back, ...gap, ...skip]);
    expect(d.dataset.trips).toHaveLength(4);
    expect(d.report.dropped["8호선"]).toEqual({ order: 1, gap: 1, rare: 1 });
  });
});

describe("번호가 바뀌며 이어 달리는 열차", () => {
  const line = { lineNm: "2호선", upbdnbSe: "내선" };
  const to성수 = (l: string) => many(4, [["a", "가", null, "23:50:00"], ["0211", "성수", "23:55:00", null]], { ...line, lnkgTrainno: l });
  const from성수 = (dep: string, o = {}) => train("N", [["0211", "성수", null, dep], ["b", "나", "23:59:00", null]], { ...line, ...o });
  const extra = Array.from({ length: 4 }, (_, i) => train(`E${i}`, [["0211", "성수", null, "10:00:00"], ["b", "나", "10:02:00", null]], line)).flat();
  const joined = (rows: RawRow[]) => run(rows).dataset.trips.filter((t) => t.stops.length === 3).length;
  test("성수에서 연결 번호가 있고 2분 이내에 출발하면 한 열차다", () => {
    const d = run([...to성수("N").slice(0, 2), ...many(4, [["a", "가", null, "10:00:00"], ["0211", "성수", "10:05:00", null]], { ...line, vldBgngDt: "x" }).map((r) => ({ ...r, trainno: "Z" + r.trainno })), ...from성수("23:56:00"), ...extra]);
    expect(d.dataset.trips.find((t) => t.stops.length === 3)?.stops.map((s) => [s[1], s[2]])).toEqual([[85800, 85800], [86100, 86160], [86340, 86340]]);
  });
  test("연결 번호가 없거나 방향이 다르거나 2분을 넘으면 잇지 않는다", () => {
    expect(joined([...to성수(""), ...from성수("23:56:00"), ...extra])).toBe(0);
    expect(joined([...to성수("N"), ...from성수("23:56:00", { upbdnbSe: "외선" }), ...extra])).toBe(0);
    expect(joined([...to성수("N"), ...from성수("23:57:30"), ...extra])).toBe(0);
  });
});

describe("새 버전 검사", () => {
  const good = run([...many(4, [A, B, C]), ...many(4, [A, B, C], { wkndSe: "주말" })]);
  test("같으면 통과한다", () => expect(compareWithPrevious(good, good)).toEqual([]));
  test("역의 주말 자료가 사라지면 막는다", () => {
    expect(compareWithPrevious(good, run(many(4, [A, B, C])))).toEqual([expect.stringContaining("weekend")]);
  });
  test("버린 열차가 크게 늘면 막는다", () => {
    const bad = Array.from({ length: 5 }, (_, i) => train(`B${i}`, [A, B, ["c", "다", "24:20:00", null]])).flat();
    const next = run([...many(4, [A, B, C]), ...many(4, [A, B, C], { wkndSe: "주말" }), ...bad]);
    expect(compareWithPrevious(good, next)).toEqual([expect.stringContaining("8호선")]);
  });
});

test("역 이름만 바뀌면 자료가 사라진 것으로 보지 않는다", () => {
  const prev = run(many(4, [A, B, C])), next = run(many(4, [A, ["b", "새나", "23:52:00", "23:52:30"], C]));
  expect(compareWithPrevious(prev, next)).toEqual([]);
});
