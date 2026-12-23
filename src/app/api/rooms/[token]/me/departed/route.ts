import { bodyOf, respond, secrets, tokenOf, type RoomContext } from "../../../../../../server/http.ts";
import { setDeparted } from "../../../../../../server/rooms.ts";

export const PUT = (request: Request, context: RoomContext) => respond(async () => {
  const body = (await bodyOf(request)) as { departed?: unknown } | null;
  await setDeparted(await tokenOf(context), (await secrets()).member, body?.departed === true, new Date());
});
