import { describe, expect, test } from "vitest";
import { cleanStops, latestDeparture, minutes, splitRuns, type TruthTrain } from "../scripts/eval/truth.ts";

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
  test("한 번호에 여러 운행이 섞여 오면 역 순서대로 풀어 나눈다", () => {
    // 신분당선 응답은 차량 하나의 하루 운행을 이렇게 섞어 보낸다.
    const mixed = t("신분당", "가 22:00, 가 23:00, 나 22:05, 다 22:10, 나 23:05, 다 23:10");
    expect(splitRuns(mixed, ["가", "나", "다"]).map((x) => x.stops.map((s) => `${s.station}${s.dep}`).join(" "))).toEqual(["가1320 나1325 다1330", "가1380 나1385 다1390"]);
  });
  test("중간 역에서 시작하는 운행도 나눈다", () => {
    const mixed = t("신분당", "나 22:00, 가 23:00, 다 22:05, 나 23:05, 다 23:10");
    expect(splitRuns(mixed, ["가", "나", "다"]).map((x) => x.stops.map((s) => s.station).join(""))).toEqual(["나다", "가나다"]);
  });
  const clean = (rows: string) => cleanStops(rows.split(", ").map((r) => { const [n, a, d] = r.split("/"); return [n, a, d]; })).map((s) => `${s.station} ${s.arr}-${s.dep}`).join(", ");
  test("급행 응답은 시각순으로 놓고, 도착이 빈 통과역을 뺀다", () => {
    expect(clean("동인천//23:06, 도원//23:07, 도화//23:11, 제물포/23:09/23:09, 주안/23:12/23:12")).toBe("동인천 1386-1386, 제물포 1389-1389, 주안 1392-1392");
  });
  test("빈칸으로 나온 00:00을 채운다", () => {
    expect(clean("가//23:58, 나//, 다/00:02/00:02")).toBe("가 1438-1438, 나 1440-1440, 다 1442-1442");
    expect(clean("가//23:56, 나/23:59/, 다/00:02/")).toBe("가 1436-1436, 나 1439-1440, 다 1442-1442");
    expect(clean("가//23:56, 나//00:01, 다/00:03/")).toBe("가 1436-1436, 나 1440-1441, 다 1443-1443");
    expect(clean("가//, 나/00:03/00:04")).toBe("가 1440-1440, 나 1443-1444");
    expect(clean("가//23:55, 나/23:58/23:58, 다//")).toBe("가 1435-1435, 나 1438-1438, 다 1440-1440");
  });
  test("도착 시각만 틀린 역은 출발 시각으로 자리를 잡고 도착을 고친다", () => {
    expect(clean("검단오류//23:31, 검암/23:08/23:43, 독정/23:40/23:40, 검바위/23:44/23:44")).toBe("검단오류 1411-1411, 독정 1420-1420, 검암 1423-1423, 검바위 1424-1424");
  });
});
