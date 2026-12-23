import { respond } from "../../../../server/http.ts";
import { calendarFile } from "../../../../server/rooms.ts";

export const GET = (_: Request, { params }: { params: Promise<{ ticket: string }> }) => respond(async () =>
  new Response(await calendarFile((await params).ticket, new Date()), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="makcha.ics"', "Cache-Control": "no-store" } }));
