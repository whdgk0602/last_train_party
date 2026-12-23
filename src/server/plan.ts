import { createPlanner, type Journey, type Planner, type UnavailableReason, type Warning } from "../core/routing/last-train.ts";
import { dayTypeOf } from "../core/service-day/service-day.ts";
import { readCurrent, readDataset } from "../core/timetable/store.ts";

export interface LegView { line: string; headsign: string; from: string; to: string; dep: number; arr: number }
export interface JourneyView { legs: LegView[]; transfers: { appliedSec: number; estimated: boolean; slackSec: number }[] }
export type PlanView = { dataDate: string } & (
  | { status: "ok"; journey: JourneyView; earlier?: JourneyView; warnings: Warning[] }
  | { status: "unavailable"; reason: UnavailableReason }
);

interface Loaded { plan: Planner; stations: Set<string>; nameOf: Map<string, string>; dataDate: string }
// Next.js는 시작 코드와 API를 따로 묶어 모듈 변수를 공유하지 않는다. 시간표를 두 번 읽지 않게 전역에 둔다.
const shared = globalThis as { __timetable?: Loaded };
function load(): Loaded {
  if (!shared.__timetable) {
    const data = readDataset();
    shared.__timetable = { plan: createPlanner(data), stations: new Set(data.stops.map((s) => s.station)), nameOf: new Map(data.stops.map((s) => [s.id, s.name])), dataDate: readCurrent().validAt };
  }
  return shared.__timetable;
}

/** 첫 이용자가 기다리지 않도록 서버가 켜질 때 평일과 주말 노선망을 만들어 둔다. */
export function warmUp() {
  const { plan } = load();
  plan("강남", "잠실", "2026-12-23");
  plan("강남", "잠실", "2026-12-26");
}

export const isStation = (id: unknown): id is string => typeof id === "string" && load().stations.has(id);
export const dataDate = () => load().dataDate;

export function isDate(value: string) {
  try { dayTypeOf(value); return /^\d{4}-\d{2}-\d{2}$/.test(value); } catch { return false; }
}

/** 브라우저에서 온 값을 확인하고 계산한다. 역 이름은 기록하지 않는다. */
export function planFor(body: unknown): PlanView | { error: string } {
  const { origin, home, date } = (body ?? {}) as Record<string, unknown>;
  if (typeof origin !== "string" || typeof home !== "string" || typeof date !== "string") return { error: "역과 날짜가 필요합니다" };
  const { plan, nameOf, dataDate } = load();
  if (!isStation(origin) || !isStation(home)) return { error: "지원하지 않는 역입니다" };
  if (!isDate(date)) return { error: "날짜가 올바르지 않습니다" };

  const view = (j: Journey): JourneyView => ({
    legs: j.legs.map((l) => ({ line: l.lineId, headsign: l.headsign, from: nameOf.get(l.fromStopId)!, to: nameOf.get(l.toStopId)!, dep: l.departureSec, arr: l.arrivalSec })),
    transfers: j.transfers.map((t, i) => ({ appliedSec: t.appliedSec, estimated: t.estimated, slackSec: j.legs[i + 1].departureSec - j.legs[i].arrivalSec - t.appliedSec })),
  });
  const r = plan(origin, home, date);
  if (r.status === "unavailable") return { dataDate, status: r.status, reason: r.reason };
  return { dataDate, status: "ok", journey: view(r.journey), earlier: r.earlierJourney && view(r.earlierJourney), warnings: r.warnings };
}
