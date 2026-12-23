import { bodyOf, forget, respond, secrets, tokenOf, type RoomContext } from "../../../../server/http.ts";
import { deleteRoom, updateRoom, viewRoom } from "../../../../server/rooms.ts";

export const GET = (_: Request, context: RoomContext) => respond(async () => viewRoom(await tokenOf(context), await secrets(), new Date()));
export const PATCH = (request: Request, context: RoomContext) => respond(async () => updateRoom(await tokenOf(context), (await secrets()).host, await bodyOf(request), new Date()));
export const DELETE = (_: Request, context: RoomContext) => respond(async () => {
  const token = await tokenOf(context);
  await deleteRoom(token, (await secrets()).host, new Date());
  await forget(token, "host");
  await forget(token, "member");
});
