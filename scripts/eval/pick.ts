// 정확도 평가 구간 50개를 결과를 보기 전에 무작위로 정한다. 앞 30개는 규칙 조정용, 뒤 20개는 최종 평가용이다.
// 실행: node scripts/eval/pick.ts <씨앗> <출력 파일>
import { existsSync, writeFileSync } from "node:fs";
import { readCatalog } from "../../src/core/timetable/store.ts";

const [seed, out] = process.argv.slice(2);
if (!seed || !out) throw new Error("씨앗과 출력 파일이 필요합니다");
if (existsSync(out)) throw new Error("이미 정한 구간을 바꾸지 않습니다");
let state = Number(seed);
const random = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
/** 모임이 많은 역에서 지원하는 아무 역으로 간다. */
const ORIGINS = ["강남", "건대입구", "고속터미널", "교대", "동대문역사문화공원", "사당", "서울역", "성수", "신촌", "안국", "여의도", "을지로3가", "잠실", "종로3가", "합정", "홍대입구"];
/** 평일, 토요일, 공휴일(성탄절) */
const DATES = ["2026-12-23", "2026-12-26", "2026-12-25"];
const homes = readCatalog().filter((s) => !s.unsupported).map((s) => s.id).sort();
for (const o of ORIGINS) if (!homes.includes(o)) throw new Error(`없는 역: ${o}`);
const list: { origin: string; home: string; date: string; set: string }[] = [];
while (list.length < 50) {
  const origin = ORIGINS[Math.floor(random() * ORIGINS.length)], home = homes[Math.floor(random() * homes.length)];
  if (origin !== home && !list.some((x) => x.home === home)) list.push({ origin, home, date: DATES[list.length % 3], set: list.length < 30 ? "조정" : "최종" });
}
writeFileSync(out, "[\n" + list.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n");
