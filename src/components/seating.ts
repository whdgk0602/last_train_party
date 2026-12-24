import type { Status } from "../core/departure/departure.ts";
import type { MemberView } from "../core/gathering/gathering.ts";

const ORDER: Status[] = ["leave_now", "prepare", "relaxed", "unavailable", "missed", "passed", "departed"];

/** 참여자 목록을 상태별로 묶는다. */
export const groups = (members: MemberView[]) => ORDER
  .map((status) => ({ status, members: members.filter((m) => m.status === status).sort((a, b) => (a.leaveAtSec ?? 0) - (b.leaveAtSec ?? 0)) }))
  .filter((g) => g.members.length);

/** 좌석 그림의 줄 나누기 */
export function benches<T>(seats: T[]): T[][] {
  const per = seats.length > 7 ? Math.ceil(seats.length / 2) : seats.length;
  return per ? Array.from({ length: Math.ceil(seats.length / per) }, (_, i) => seats.slice(i * per, (i + 1) * per)) : [];
}
