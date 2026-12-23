import { bodyOf, forget, respond, secrets, tokenOf, type RoomContext } from "../../../../../server/http.ts";
import { leaveRoom, updateMember } from "../../../../../server/rooms.ts";

export const PATCH = (request: Request, context: RoomContext) => respond(async () => updateMember(await tokenOf(context), (await secrets()).member, await bodyOf(request), new Date()));
export const DELETE = (_: Request, context: RoomContext) => respond(async () => {
  const token = await tokenOf(context);
  await leaveRoom(token, (await secrets()).member, new Date());
  await forget(token, "member");
});
