const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");

/** 한 줄은 75바이트까지다. 이어지는 줄은 공백으로 시작한다. */
function fold(line: string): string {
  let out = "", bytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > 75) { out += "\r\n "; bytes = 1; }
    out += ch; bytes += n;
  }
  return out;
}

/** 일정에는 집 근처 역을 적지 않는다. */
export function leaveEvent(e: { uid: string; title: string; serviceDate: string; leaveAtSec: number; now: Date }): string {
  const start = Date.parse(`${e.serviceDate}T00:00:00+09:00`) + e.leaveAtSec * 1000;
  const alarm = (trigger: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:나갈 시각", `TRIGGER:${trigger}`, "END:VALARM"];
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//makcha//KO", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${e.uid}@makcha`, `DTSTAMP:${stamp(e.now)}`, `DTSTART:${stamp(new Date(start))}`, `DTEND:${stamp(new Date(start + 10 * 60_000))}`,
    `SUMMARY:${escape(e.title)} 나갈 시각`, "DESCRIPTION:시간표 기준이라 실제 운행과 다를 수 있어요.",
    ...alarm("-PT10M"), ...alarm("PT0M"), "END:VEVENT", "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
}
