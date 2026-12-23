import { describe, expect, test } from "vitest";
import { linkTrains, runTimes, type Call } from "../src/core/timetable/link.ts";

const c = (stop: string, arr: number | undefined, dep: number | undefined, dest: string): Call => ({ stop, arr, dep, dest });
/** 열차를 역별 시각표로 흩뜨린다. */
const scatter = (trains: Call[][]) => trains.flat().sort((a, b) => (a.stop + (a.arr ?? a.dep) < b.stop + (b.arr ?? b.dep) ? 1 : -1));
const path = (r: { trains: Call[][] }) => r.trains.map((t) => t.map((x) => `${x.stop}${x.arr ?? ""}-${x.dep ?? ""}`).join(" ")).sort();
const local = (t: number, dest = "D") => [c("A", undefined, t, dest), c("B", t + 100, t + 120, dest), c("C", t + 220, t + 240, dest), c("D", t + 340, undefined, dest)];
const express = (t: number) => [c("A", undefined, t, "D"), c("D", t + 200, undefined, "D")];
const known = runTimes([local(0), local(0), express(0)]);

describe("열차 번호 없이 열차 잇기", () => {
  test("뒤섞인 역별 시각표에서 같은 열차를 찾는다", () => {
    const trains = [local(1000), local(1300), local(1600)];
    const r = linkTrains(scatter(trains), known);
    expect(path(r)).toEqual(path({ trains })); expect(r.loose).toBe(0);
  });
  test("급행이 앞지르고 거의 동시에 출발해도 섞지 않는다", () => {
    const trains = [local(1000), express(1090), local(1400)];
    expect(path(linkTrains(scatter(trains), known))).toEqual(path({ trains }));
  });
  test("종착역이 다르면 잇지 않는다", () => {
    const short = [c("A", undefined, 1000, "C"), c("B", 1100, 1120, "C"), c("C", 1220, undefined, "C")];
    const trains = [short, local(1010)];
    expect(path(linkTrains(scatter(trains), known))).toEqual(path({ trains }));
  });
  test("시간표가 바뀌어 역 사이 시간이 조금 달라도 잇는다", () => {
    const slower = [c("A", undefined, 1000, "D"), c("B", 1115, 1135, "D"), c("C", 1240, 1260, "D"), c("D", 1365, undefined, "D")];
    expect(linkTrains(scatter([slower]), known).trains).toHaveLength(1);
  });
  test("도착 시각이 없는 통과역도 잇고, 중간에서 출발하는 열차에는 앞 열차를 잇지 않는다", () => {
    const pass = local(1000); pass[1] = c("B", undefined, 1100, "D");
    const trains = [pass, local(1300).slice(1).map((x, i) => (i ? x : { ...x, arr: undefined }))];
    expect(path(linkTrains(scatter(trains), known))).toEqual(path({ trains }));
  });
  test("짝을 못 찾은 행은 억지로 잇지 않고 센다", () => {
    const t = local(1000); t.splice(1, 1); // B 행이 빠졌다
    const r = linkTrains(scatter([t]), known);
    expect(path(r)).toEqual(["A-1000", "C1220-1240 D1340-"]); expect(r.loose).toBe(2);
  });
  test("가까운 열차끼리 바꿔 잇지 않고 전체가 가장 잘 맞게 잇는다", () => {
    const trains = [local(1000), local(1040), local(1080)];
    expect(path(linkTrains(scatter(trains), known))).toEqual(path({ trains }));
  });
});
