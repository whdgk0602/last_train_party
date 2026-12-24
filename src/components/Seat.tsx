const body = (y: number) => `M19 ${y}a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM11 ${y + 56}V${y + 38}a21 21 0 0 1 42 0V${y + 56}Z`;

/** 전철 좌석 한 칸. 뜻은 옆의 글자가 전하고 그림은 거드는 역할만 한다. */
export function Seat({ standing, first }: { standing?: boolean; first?: boolean }) {
  const ring = standing ? "var(--accent)" : "var(--line)", fill = first ? "var(--accent)" : "var(--person)";
  return (
    <svg className="seat" viewBox="0 0 64 128" fill="none" aria-hidden="true">
      <path d="M32 2V12" stroke={ring} strokeWidth="4" />
      <circle cx="32" cy="20" r="7" stroke={ring} strokeWidth="3.5" />
      <rect x="5" y="72" width="54" height="46" rx="9" fill="var(--surface)" />
      {standing && <path d="M50 86L53 54L38 27" stroke={fill} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />}
      <path d={body(standing ? 47 : 58)} fill={fill} />
      <rect x="2" y="106" width="60" height="18" rx="7" fill="var(--seat)" />
    </svg>
  );
}
