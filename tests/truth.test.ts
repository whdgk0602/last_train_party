import { describe, expect, test } from "vitest";
import { latestDeparture, minutes, splitBackward, type TruthTrain } from "../scripts/eval/truth.ts";

const t = (line: string, path: string): TruthTrain => ({ line, no: path, stops: path.split(", ").map((p) => { const [n, m] = p.split(" "); return { station: n, arr: minutes(m)!, dep: minutes(m)! }; }) });
const walk = () => 120;
describe("공식 시각으로 정답 구하기", () => {
  test("갈아타서 도착할 수 있는 가장 늦은 출발을 찾는다", () => {
    const trains = [t("1", "가 23:00, 나 23:10"), t("1", "가 23:20, 나 23:30"), t("1", "가 23:40, 나 23:50"), t("2", "나 23:35, 다 23:45")];
    expect(latestDeparture(trains, "가", "다", walk)).toEqual({ sure: minutes("23:20"), maybe: minutes("23:20") });
  });
  test("초를 몰라 갈아탈 수 있는지 불확실하면 범위로 답한다", () => {
    const trains = [t("1", "가 23:00, 나 23:10"), t("1", "가 23:20, 나 23:33"), t("2", "나 23:35, 다 23:45")];
    expect(latestDeparture(trains, "가", "다", walk)).toEqual({ sure: minutes("23:00"), maybe: minutes("23:20") });
  });
  test("자정을 넘고, 갈 수 없으면 없음으로 답한다", () => {
    const trains = [t("1", "가 23:50, 나 00:10"), t("2", "나 00:20, 다 00:30")];
    expect(latestDeparture(trains, "가", "다", walk).sure).toBe(minutes("23:50")); expect(latestDeparture(trains, "다", "가", walk)).toEqual({ sure: undefined, maybe: undefined });
  });
  test("같은 노선에서 앞 열차가 끝나고 바로 이어 떠나는 열차는 계속 타고 간다", () => {
    const trains = [t("2", "가 23:00, 성수 23:10"), t("2", "성수 23:10, 다 23:20")];
    expect(latestDeparture(trains, "가", "다", walk, new Set(["2|성수"])).sure).toBe(minutes("23:00")); expect(latestDeparture(trains, "가", "다", walk).maybe).toBeUndefined();
  });
  test("한 번호에 두 열차가 섞여 시각이 거꾸로 가면 나눈다", () => {
    expect(splitBackward(t("1", "가 23:50, 나 23:58, 다 23:00, 라 23:10")).map((x) => x.stops.map((s) => s.station).join(""))).toEqual(["가나", "다라"]);
  });
});
