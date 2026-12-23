import { describe, expect, test } from "vitest";
import { buildCatalog, parseCoordinateCsv } from "../src/core/stations/catalog.ts";
import { nearestStations } from "../src/core/stations/nearest.ts";
import { searchStations } from "../src/core/stations/search.ts";
import { build } from "./helpers.ts";

const data = build([
  { line: "4호선", id: "A", path: "창동 23:00, 동대문역사문화공원 23:20" }, { line: "4호선", id: "B", day: "weekend", path: "창동 23:00, 동대문역사문화공원 23:20" },
  { line: "1호선", id: "C", path: "창동 23:00, 의정부 23:20, 서울역 23:40" }, { line: "7호선", id: "D", path: "이수 23:00, 동대문입구 23:03, 서울숲 23:09" },
]);
data.stops.find((s) => s.name === "이수")!.station = "총신대입구";
const raw = [{ lineNm: "경의선", stnNm: "문산" }, { lineNm: "경춘선", stnNm: "문산" }, { lineNm: "경의선", stnNm: "서울역" }, { lineNm: "경의선", stnNm: null }, { lineNm: "경의선", stnNm: "서울역역" }];
const catalog = buildCatalog(data, raw, [{ name: "창동", lat: 37.653, lng: 127.047 }, { name: "서울역", lat: 37.553, lng: 126.972 }]);
const find = (id: string) => catalog.find((s) => s.id === id);

describe("역 목록", () => {
  test("노선과, 요일별로 시간표가 없는 노선을 알려준다", () => {
    expect(find("창동")).toEqual({ id: "창동", names: ["창동"], lines: ["1호선", "4호선"], missing: { weekday: [], weekend: ["1호선"] }, lat: 37.653, lng: 127.047 });
  });
  test("이름이 다른 같은 역은 하나다", () => expect(find("총신대입구")?.names).toEqual(["이수"]));
  test("지원하지 않는 역도 이유를 알리려고 넣는다", () => {
    expect(find("문산")).toEqual({ id: "문산", names: ["문산"], lines: ["경의선", "경춘선"], unsupported: true, missing: { weekday: [], weekend: [] } });
    expect(find("서울역")?.unsupported).toBeUndefined();
    expect(find("서울역역")).toBeUndefined(); // 원본의 잘못된 이름
  });
});

describe("역 검색", () => {
  const ids = (q: string) => searchStations(catalog, q).map((s) => s.id);
  test("앞이 같은 역을 먼저, 짧은 이름을 먼저 보여준다", () => expect(ids("동대문")).toEqual(["동대문입구", "동대문역사문화공원"]));
  test("중간 글자로도 찾는다", () => expect(ids("역사")).toEqual(["동대문역사문화공원"]));
  test("'역'을 붙이거나 띄어 써도 찾는다", () => { expect(ids("창동역")).toEqual(["창동"]); expect(ids(" 창 동 ")).toEqual(["창동"]); expect(ids("서울역")).toEqual(["서울역"]); });
  test("다른 이름과 별명으로 찾는다", () => { expect(ids("이수")).toEqual(["총신대입구"]); expect(ids("DDP")).toEqual(["동대문역사문화공원"]); });
  test("'서울'은 서울역을 먼저 보여준다", () => expect(ids("서울")).toEqual(["서울역", "서울숲"]));
  test("빈 검색어는 결과가 없다", () => expect(ids(" ")).toEqual([]));
});

describe("가까운 역", () => {
  test("가까운 순서와 걷는 시간을 준다", () => {
    const r = nearestStations(catalog, { lat: 37.653, lng: 127.057 });
    expect(r.map((x) => x.station.id)).toEqual(["창동", "서울역"]);
    expect(r[0].meters).toBeGreaterThan(870); expect(r[0].meters).toBeLessThan(890);
    expect(r[0].walkMinutes).toBe(16); // 880m × 1.3 ÷ 1.2m/s
  });
});

test("바뀌기 전 이름으로도 새 이름의 역을 찾는다", () => {
  const list = buildCatalog(build([{ line: "인천2호선", id: "S", path: "서해구청 23:00, 석남 23:05" }]), [], []);
  expect(searchStations(list, "서구청").map((s) => s.id)).toEqual(["서해구청"]);
});

test("좌표 파일의 옛 역 이름을 바꾼다", () => {
  const csv = "연번,호선,고유역번호(외부역코드),역명,위도,경도,작성일자,작성기준일\r\n1,1,150,서울,37.5,126.9,x,y\r\n2,4,409,당고개,37.6,127.0,x,y\r\n3,7,2730,뚝섬유원지,37.5,127.0,x,y\r\n";
  expect(parseCoordinateCsv(csv).map((c) => c.name)).toEqual(["서울역", "불암산", "자양"]);
});
