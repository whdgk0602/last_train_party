import { bodyOf, keep, respond, secrets, tokenOf, type RoomContext } from "../../../../../server/http.ts";
import { checkRecovery, reissue, RoomError, type Role } from "../../../../../server/rooms.ts";

async function read(request: Request) {
  const { role, secret } = ((await bodyOf(request)) ?? {}) as { role?: unknown; secret?: unknown };
  if (role !== "host" && role !== "member") throw new RoomError("invalid", "링크가 올바르지 않아요.");
  return { role: role as Role, secret: typeof secret === "string" ? secret : "" };
}
/** 새 복구 링크 만들기 */
export const POST = (request: Request, context: RoomContext) => respond(async () => {
  const token = await tokenOf(context), { role } = await read(request);
  const recovery = await reissue(token, role, (await secrets())[role], new Date());
  await keep(token, role, recovery);
  return { recovery };
});
/** 복구 링크의 토큰을 쿠키로 바꾸기 */
export const PUT = (request: Request, context: RoomContext) => respond(async () => {
  const token = await tokenOf(context), { role, secret } = await read(request);
  await checkRecovery(token, role, secret, new Date());
  await keep(token, role, secret);
});
