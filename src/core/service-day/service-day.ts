export type ServiceDay = "weekday" | "weekend"; // 공휴일은 weekend

const DAY_MS = 86_400_000;
const KST_MS = 9 * 3_600_000;
/** 04:00 전이면 전날 운행일로 본다. */
const BOUNDARY_MS = 4 * 3_600_000;

// 한국천문연구원 월력요항. 임시공휴일은 발표되면 추가한다.
// https://astro.kasi.re.kr/kor/life/post/calendarData?search_year=2027
const COVERED = { from: "2026-12-01", to: "2027-12-31" };
const HOLIDAYS = new Set([
  "2026-12-25",
  "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-03-01",
  "2027-05-01", "2027-05-03", "2027-05-05", "2027-05-13", "2027-06-06", "2027-07-17", "2027-07-19",
  "2027-08-15", "2027-08-16", "2027-09-14", "2027-09-15", "2027-09-16",
  "2027-10-03", "2027-10-04", "2027-10-09", "2027-10-11", "2027-12-25", "2027-12-27",
]);

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function parseDate(date: string): number {
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms) || isoDate(ms) !== date) throw new Error(`잘못된 날짜: ${date}`);
  return ms;
}

export function serviceDateOf(now: Date): string {
  return isoDate(now.getTime() + KST_MS - BOUNDARY_MS);
}

/** 공휴일 목록이 없는 기간의 평일은 undefined. 추측하지 않는다. */
export function dayTypeOf(serviceDate: string): ServiceDay | undefined {
  const weekday = new Date(parseDate(serviceDate)).getUTCDay();
  if (weekday === 0 || weekday === 6 || HOLIDAYS.has(serviceDate)) return "weekend";
  return serviceDate >= COVERED.from && serviceDate <= COVERED.to ? "weekday" : undefined;
}

export function toKoreanDateTime(serviceDate: string, sec: number): { date: string; time: string } {
  const iso = new Date(parseDate(serviceDate) + sec * 1000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}
