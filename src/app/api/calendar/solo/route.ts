import { leaveEvent } from "../../../../core/calendar/ics.ts";
import { json } from "../../../../server/http.ts";
import { isDate } from "../../../../server/plan.ts";

const DAY_END = 28 * 3600; // 다음 날 새벽 4시까지를 같은 밤으로 본다

/** 혼자 쓰기의 일정 파일. 저장하지 않고, 주소에는 날짜와 나갈 시각만 받는다. 역은 받지 않는다. */
export function GET(request: Request) {
  const q = new URL(request.url).searchParams, date = q.get("date") ?? "", at = q.get("at") ?? "";
  if (!isDate(date) || !/^\d{1,6}$/.test(at) || Number(at) >= DAY_END) return json({ error: "날짜나 시각이 올바르지 않아요." }, 400);
  const file = leaveEvent({ uid: `solo-${date}-${at}`, title: "막차모임", serviceDate: date, leaveAtSec: Number(at), now: new Date() });
  return new Response(file, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="makcha.ics"', "Cache-Control": "no-store" } });
}
