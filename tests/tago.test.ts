import { describe, expect, test } from "vitest";
import { correctDwell, replaceLines, type TagoEntry } from "../src/core/timetable/tago.ts";
import { at, build } from "./helpers.ts";

const hms = (t: string) => t.replaceAll(":", "") + "00";
/** "서울 06:00, 공덕 06:05" 처럼 쓴다. "공덕 =06:03"은 서지 않고 지나가는 행이다. */
function tago(line: string, trains: { dest: string; path: string; day?: "weekday" | "weekend" }[]): TagoEntry[] {
  const out = new Map<string, TagoEntry>();
  for (const { dest, path, day = "weekday" } of trains) path.split(/,\s*/).forEach((p, i, all) => {
    const [name, t] = p.split(" "), pass = t.startsWith("="), key = name + day;
    if (!out.has(key)) out.set(key, { line, name, day, times: [] });
    out.get(key)!.times.push([i === 0 || pass ? "0" : hms(t), i === all.length - 1 ? "0" : hms(t.replace("=", "")), dest]);
  });
  return [...out.values()];
}
const old = build([
  { line: "공항철도", id: "옛1", path: "서울 05:00, 공덕 05:05, 계양 05:20, 공항 05:40" }, { line: "공항철도", id: "옛2", day: "weekend", path: "서울 05:00, 공덕 05:05, 계양 05:20, 공항 05:40" },
  { line: "공항철도", id: "직통", path: "서울 05:10, 공항 05:42" }, { line: "2호선", id: "그대로", path: "강남 05:00, 역삼 05:03" },
]);
const paths = (d: ReturnType<typeof replaceLines>["dataset"], line = "공항철도", day = "weekday") =>
  d.trips.filter((t) => t.line === line && t.day === day).map((t) => t.stops.map(([s, , dep]) => `${d.stops[s].name} ${dep / 60}`).join(", ")).sort();
const min = (s: string) => s.split(", ").map((p) => { const [n, t] = p.split(" "); return `${n} ${at(t) / 60}`; }).join(", ");

describe("잘못 적힌 정차 시간", () => {
  const entry = (name: string, day: "weekday" | "weekend"): TagoEntry => ({ line: "1호선", name, day, times: [["231100", "231230", "용산"], ["232000", "232030", "용산"], ["233100", "233230", "구로"], ["0", "234000", "용산"]] });
  test("정한 역·요일·종착역에서 정차 시간이 그 값일 때만 출발을 당긴다", () => {
    const fixed = correctDwell([entry("부천", "weekend"), entry("부천", "weekday"), entry("송내", "weekend")], { line: "1호선", name: "부천", day: "weekend", dest: "용산", wrong: 90, right: 30 });
    expect(fixed[0].times).toEqual([["231100", "231130", "용산"], ["232000", "232030", "용산"], ["233100", "233230", "구로"], ["0", "234000", "용산"]]);
    expect(fixed.slice(1)).toEqual([entry("부천", "weekday"), entry("송내", "weekend")]);
  });
  test("시와 날이 넘어가도 맞다", () => {
    const e: TagoEntry = { line: "1호선", name: "부천", day: "weekend", times: [["225930", "230100", "용산"], ["235930", "000100", "용산"]] };
    expect(correctDwell([e], { line: "1호선", name: "부천", day: "weekend", dest: "용산", wrong: 90, right: 30 })[0].times).toEqual([["225930", "230000", "용산"], ["235930", "000000", "용산"]]);
  });
});

describe("TAGO 시간표로 노선 바꾸기", () => {
  test("정한 노선만 바꾸고 다른 노선은 그대로 둔다", () => {
    const { dataset } = replaceLines(old, tago("공항철도", [{ dest: "공항", path: "서울 23:00, 공덕 23:05, 계양 23:20, 공항 23:40" }, { dest: "공항", day: "weekend", path: "서울 22:00, 공덕 22:05, 계양 22:20, 공항 22:40" }]));
    expect(paths(dataset)).toEqual([min("서울 23:00, 공덕 23:05, 계양 23:20, 공항 23:40")]); expect(paths(dataset, "공항철도", "weekend")).toHaveLength(1);
    expect(paths(dataset, "2호선")).toEqual([min("강남 05:00, 역삼 05:03")]); expect(dataset.stops).toEqual(old.stops);
  });
  test("서지 않고 지나가는 역에서는 탈 수 없다", () => {
    const { dataset, report } = replaceLines(old, tago("공항철도", [{ dest: "공항", path: "서울 23:10, 공덕 =23:13, 계양 =23:26, 공항 23:42" }, { dest: "공항", path: "서울 23:00, 공덕 23:05, 계양 23:20, 공항 23:40" }]));
    expect(paths(dataset)).toEqual([min("서울 23:00, 공덕 23:05, 계양 23:20, 공항 23:40"), min("서울 23:10, 공항 23:42")]);
    expect(report["공항철도"]).toMatchObject({ trains: 2, passing: 2, loose: 0 });
  });
  test("직통이 느려져 일반 열차 시간과 더 비슷해도 지나가는 역에 잇지 않는다", () => {
    const { dataset } = replaceLines(old, tago("공항철도", [{ dest: "공항", path: "서울 23:10, 공덕 =23:14, 계양 =23:23, 공항 23:43" }]));
    expect(paths(dataset)).toEqual([min("서울 23:10, 공항 23:43")]);
  });
  test("앞이 끊긴 열차의 통과역을 시발역으로 보지 않는다", () => {
    // 서울→공덕이 너무 오래 걸려 이어지지 않는다. 공덕 23:20은 지나가는 행일 수 있어 태우면 안 된다.
    const { dataset, report } = replaceLines(old, tago("공항철도", [{ dest: "공항", path: "서울 23:10, 공덕 =23:20, 계양 23:35, 공항 23:55" }]));
    expect(paths(dataset)).toEqual([min("계양 23:35, 공항 23:55")]); expect(report["공항철도"].broken).toBe(2);
  });
  test("종착역 반대쪽으로 거슬러 잇지 않는다", () => {
    // 공덕 23:05 출발과 서울 23:10 출발의 간격이 서울→공덕 이동 시간과 같다.
    const both = [{ dest: "공항", path: "서울 23:00, 공덕 23:05, 계양 23:21, 공항 23:40" }, { dest: "공항", path: "서울 23:10, 공덕 23:15, 계양 23:30, 공항 23:50" }];
    const { dataset, report } = replaceLines(old, tago("공항철도", both));
    expect(paths(dataset)).toEqual(both.map((t) => min(t.path))); expect(report["공항철도"].loose).toBe(0);
  });
  test("종착역 도착 행이 빠진 열차는 확인된 역까지만 쓴다", () => {
    const e = tago("공항철도", [{ dest: "공항", path: "서울 23:00, 공덕 23:05, 계양 23:20, 공항 23:40" }, { dest: "공항", path: "서울 22:00, 공덕 22:05, 계양 22:20, 공항 22:40" }]);
    const last = e.find((x) => x.name === "공항")!; last.times.shift();
    const { dataset, report } = replaceLines(old, e);
    expect(paths(dataset)).toEqual([min("서울 22:00, 공덕 22:05, 계양 22:20, 공항 22:40"), min("서울 23:00, 공덕 23:05, 계양 23:20")]); expect(report["공항철도"]).toMatchObject({ trains: 2, broken: 1 });
  });
  test("종착역 이름이 늘 다른 역에서 끝나면 실제로 끝나는 역으로 바로잡는다", () => {
    const wrong = tago("공항철도", [{ dest: "서울", path: "서울 23:00, 공덕 23:05, 계양 23:20" }]);
    const { dataset, report } = replaceLines(old, wrong);
    expect(dataset.trips.find((t) => t.line === "공항철도")!.parts[0].dest).toBe("계양"); expect(report["공항철도"].renamed).toEqual({ 서울: "계양" });
  });
  test("종착역 이름과 끝나는 역이 때에 따라 다르면 바로잡지 않고 버린다", () => {
    const mixed = tago("공항철도", [{ dest: "계양", path: "서울 23:00, 공덕 23:05, 계양 23:20" }, { dest: "계양", path: "서울 22:00, 공덕 22:05" }]);
    const { dataset, report } = replaceLines(old, mixed);
    expect(paths(dataset)).toEqual([min("서울 23:00, 공덕 23:05, 계양 23:20")]); expect(report["공항철도"].renamed).toEqual({});
  });
  test("중간 역에서 출발하는 열차는 지나가는 열차로 보지 않는다", () => {
    const { dataset, report } = replaceLines(old, tago("공항철도", [{ dest: "공항", path: "계양 05:30, 공항 05:50" }]));
    expect(paths(dataset)).toEqual([min("계양 05:30, 공항 05:50")]); expect(report["공항철도"].passing).toBe(0);
  });
  test("지나가는 열차 바로 뒤에 시발역을 떠나는 열차를 빼지 않는다", () => {
    const both = build([{ line: "공항철도", id: "가", path: "서울 05:00, 공덕 05:05, 계양 05:20, 공항 05:40" }, { line: "공항철도", id: "나", path: "공항 05:00, 계양 05:20, 공덕 05:35, 서울 05:40" }, { line: "공항철도", id: "직통", path: "서울 05:10, 공항 05:42" }]);
    const { dataset } = replaceLines(both, tago("공항철도", [{ dest: "공항", path: "서울 23:10, 공덕 =23:13, 계양 =23:26, 공항 23:42" }, { dest: "공항", path: "서울 23:15, 공덕 23:20, 계양 23:35, 공항 23:55" }]));
    expect(paths(dataset)).toEqual([min("서울 23:10, 공항 23:42"), min("서울 23:15, 공덕 23:20, 계양 23:35, 공항 23:55")]);
  });
  // 가-나-다-라-마 순서의 노선. 옛 자료는 마로 가는 방향의 마지막 구간을 모른다.
  const old1 = build([{ line: "1호선", id: "완행", path: "가 05:00, 나 05:03, 다 05:06, 라 05:09" }, { line: "1호선", id: "반대", path: "마 05:00, 라 05:03, 다 05:06, 나 05:09, 가 05:12" }]);
  const run = (h: number, m: number, parts: [string, number][]) => parts.map(([n, d]) => `${n.replace("=", "")} ${n.includes("=") ? "=" : ""}${String(h + Math.floor((m + d) / 60)).padStart(2, "0")}:${String((m + d) % 60).padStart(2, "0")}`).join(", ");
  const starts: [number, number][] = [[6, 0], [6, 13], [6, 31], [6, 40], [7, 2], [7, 20], [7, 29], [7, 55]];
  test("옛 자료에 없는 급행 정차역과 마지막 구간을 새 자료에서 배운다", () => {
    const local = starts.map(([h, m]) => ({ dest: "마", path: run(h, m, [["가", 0], ["나", 3], ["다", 6], ["라", 9], ["마", 12]]) }));
    const rapid = starts.map(([h, m]) => ({ dest: "마", path: run(h, m, [["가", 5], ["다", 9], ["마", 13]]) }));
    const { dataset, report } = replaceLines(old1, tago("1호선", [...local, ...rapid]));
    expect(paths(dataset, "1호선")).toEqual([...local, ...rapid].map((t) => min(t.path)).sort()); expect(report["1호선"]).toMatchObject({ trains: 16, broken: 0 });
  });
  test("정차역 사이에서 한 역만 지나가도 그 역에서 탈 수 없다", () => {
    const rapid = starts.map(([h, m]) => ({ dest: "마", path: run(h, m, [["가", 0], ["나", 3], ["다=", 5], ["라", 8], ["마", 11]]) }));
    const { dataset, report } = replaceLines(old1, tago("1호선", rapid));
    expect(paths(dataset, "1호선")).toEqual(rapid.map((t) => min(t.path.split(", ").filter((p) => !p.startsWith("다")).join(", "))).sort()); expect(report["1호선"]).toMatchObject({ trains: 8, passing: 8 });
  });
  test("모르는 구간을 달려 끝까지 이어지지 않는 열차는 쓰지 않고 센다", () => {
    const local = build([{ line: "공항철도", id: "가", path: "서울 05:00, 공덕 05:05, 계양 05:20, 공항 05:40" }]); // 직통 구간을 모른다
    const { dataset, report } = replaceLines(local, tago("공항철도", [{ dest: "공항", path: "서울 23:10, 공항 23:42" }, { dest: "공항", path: "서울 23:15, 공덕 23:20, 계양 23:35, 공항 23:55" }]));
    expect(paths(dataset)).toEqual([min("서울 23:15, 공덕 23:20, 계양 23:35, 공항 23:55")]); expect(report["공항철도"]).toMatchObject({ trains: 1, broken: 2 });
  });
  test("자정이 지난 시각은 전날 운행일로 센다", () => {
    const { dataset } = replaceLines(old, tago("공항철도", [{ dest: "공항", path: "계양 23:50, 공항 00:10" }]));
    expect(dataset.trips.find((t) => t.line === "공항철도")!.stops.map((s) => s[2])).toEqual([at("23:50"), at("24:10")]);
  });
  test("괄호가 붙은 역 이름을 맞추고, 모르는 역은 멈춘다", () => {
    const e = tago("공항철도", [{ dest: "공항(제1)", path: "계양 23:00, 공항(제1) 23:20" }]);
    expect(paths(replaceLines(old, e).dataset)).toEqual([min("계양 23:00, 공항 23:20")]);
    expect(() => replaceLines(old, tago("공항철도", [{ dest: "새역", path: "계양 23:00, 새역 23:20" }]))).toThrow(/새역/);
  });
});
