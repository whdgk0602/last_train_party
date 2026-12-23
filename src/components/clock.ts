import { toKoreanDateTime } from "../core/service-day/service-day.ts";

export const clock = (sec: number) => toKoreanDateTime("2026-01-01", sec).time;
export const isNextDay = (sec: number) => sec >= 86_400;
export const minutes = (sec: number) => Math.ceil(sec / 60);

export function duration(sec: number): string {
  const m = minutes(sec), h = Math.floor(m / 60);
  return h ? `${h}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${m}분`;
}
export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
