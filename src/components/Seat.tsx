import type { Status } from "../core/departure/departure.ts";

const body = (y: number) => `M19 ${y}a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM11 ${y + 56}V${y + 38}a21 21 0 0 1 42 0V${y + 56}Z`;
/** vacant는 빈자리, you는 아직 참여하지 않은 내 자리 */
export type SeatLook = Status | "vacant" | "you";
const OUTLINE: Partial<Record<SeatLook, [color: string, dash?: string]>> = { missed: ["var(--danger)"], passed: ["var(--text-sub)", "4 4"], unavailable: ["var(--text-sub)"], you: ["var(--accent)", "4 4"] };

/** 전철 좌석 한 칸. 뜻은 옆의 글자가 전하고 그림은 거드는 역할만 한다. */
export function Seat({ look, first }: { look: SeatLook; first?: boolean }) {
  const up = look === "leave_now", empty = look === "vacant" || look === "departed";
  const ring = up || look === "you" ? "var(--accent)" : look === "prepare" ? "var(--ready)" : "var(--line)", fill = first ? "var(--accent)" : "var(--person)";
  const outline = OUTLINE[look];
  return (
    <svg className="seat" viewBox="0 0 64 128" fill="none" aria-hidden="true">
      <path d="M32 2V12" stroke={ring} strokeWidth="4" />
      <circle cx="32" cy="20" r="7" stroke={ring} strokeWidth="3.5" />
      <rect x="5" y="72" width="54" height="46" rx="9" fill="var(--surface)" />
      {up && <path d="M50 86L53 54L38 27" stroke={fill} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />}
      {!empty && (outline ? <path d={body(58)} stroke={outline[0]} strokeWidth="2.5" strokeDasharray={outline[1]} /> : <path d={body(up ? 47 : 58)} fill={fill} />)}
      {look === "unavailable" && <path d="M27.5 91a4.5 4.5 0 1 1 6.5 4c-1.5 .8 -2 1.5 -2 3M32 102.5V102.6" stroke="var(--text)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
      <rect x="2" y="106" width="60" height="18" rx="7" fill="var(--seat)" />
    </svg>
  );
}
