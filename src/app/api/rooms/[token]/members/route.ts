import { bodyOf, ipOf, keep, respond, tokenOf, type RoomContext } from "../../../../../server/http.ts";
import { joinRoom, limit } from "../../../../../server/rooms.ts";

export const POST = (request: Request, context: RoomContext) => respond(async () => {
  const token = await tokenOf(context), now = new Date();
  await limit("join", ipOf(request), now);
  const { memberToken } = await joinRoom(token, await bodyOf(request), now);
  await keep(token, "member", memberToken);
  return { recovery: memberToken }; // 복구 링크를 보여주기 위해 이때 한 번만 준다
});
