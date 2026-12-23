import { respond, secrets, tokenOf, type RoomContext } from "../../../../../server/http.ts";
import { calendarTicket } from "../../../../../server/rooms.ts";

export const POST = (_: Request, context: RoomContext) => respond(async () => ({ url: `/api/calendar/${await calendarTicket(await tokenOf(context), (await secrets()).member, new Date())}` }));
