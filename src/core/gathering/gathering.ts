import type { Status } from "../departure/departure.ts";
import { clock } from "../service-day/format.ts";

/** 모임 화면에 보내는 참여자. 역, 경로, 여유 시간, 계산하지 못한 이유는 일부러 넣지 않는다. */
export interface MemberView { id: string; nickname: string; leaveAtSec?: number; status: Status; manual: boolean; mine: boolean }

const WAITING: Status[] = ["relaxed", "prepare", "leave_now"];

export function summarize(members: MemberView[]) {
  const waiting = members
    .filter((m): m is MemberView & { leaveAtSec: number } => m.leaveAtSec !== undefined && WAITING.includes(m.status))
    .sort((a, b) => a.leaveAtSec - b.leaveAtSec);
  return {
    first: waiting.filter((m) => m.leaveAtSec === waiting[0].leaveAtSec),
    next: waiting.filter((m) => m.leaveAtSec !== waiting[0].leaveAtSec),
    unknown: members.filter((m) => m.status === "unavailable"),
    missed: members.filter((m) => m.status === "missed"),
  };
}

export const names = (members: MemberView[]) => members.map((m) => m.nickname).join(", ");
export const unknownWarning = (unknown: MemberView[]) => `${names(unknown)} 님의 시각을 몰라요. 더 일찍 나가야 할 수 있어요.`;
export const missedWarning = (missed: MemberView[]) => `${names(missed)} 님은 계산된 지하철 막차를 타기 어려워요. 다른 방법을 확인해 주세요.`;

export function shareText(title: string, members: MemberView[]): string {
  const { first, next, unknown, missed } = summarize(members);
  const lines: string[] = [];
  if (first.length) {
    lines.push(`[${title}] ${unknown.length ? "확인된 사람 중 " : ""}첫 출발 ${clock(first[0].leaveAtSec)} ${names(first)}`);
    if (next.length) lines.push(`다음 ${next.map((m) => `${clock(m.leaveAtSec)} ${m.nickname}`).join(" · ")}`);
  } else lines.push(members.length && members.every((m) => m.status === "departed") ? `[${title}] 모두 출발했어요` : `[${title}] 첫 출발 시각을 알 수 없어요`);
  if (missed.length) lines.push(missedWarning(missed));
  if (unknown.length) lines.push(unknownWarning(unknown));
  if (first.length) lines.push("시간표 기준이라 실제 운행과 다를 수 있어요");
  return lines.join("\n");
}

export const roomTitle = (title: string, date: string) =>
  title || `${new Intl.DateTimeFormat("ko-KR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))} 밤 모임`;
