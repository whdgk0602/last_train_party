import { bodyOf, ipOf, keep, respond } from "../../../server/http.ts";
import { createRoom, limit } from "../../../server/rooms.ts";

export const POST = (request: Request) => respond(async () => {
  const now = new Date();
  await limit("create", ipOf(request), now);
  const { token, hostToken } = await createRoom(await bodyOf(request), now);
  await keep(token, "host", hostToken);
  return { token };
});
