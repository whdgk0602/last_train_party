import { cookies } from "next/headers";
import { RoomError, type ErrorCode, type Role } from "./rooms.ts";

const STATUS: Record<ErrorCode, number> = { invalid: 400, forbidden: 403, not_found: 404, full: 409, too_many: 429 };
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function respond(work: () => Promise<Response | object | void>): Promise<Response> {
  try {
    const r = await work();
    return r instanceof Response ? r : json(r ?? {});
  } catch (e) {
    if (e instanceof RoomError) return json({ error: e.message, code: e.code }, STATUS[e.code]);
    // 요청 내용에는 역과 토큰이 있으므로 오류 종류만 남긴다.
    console.error("모임 API 오류:", e instanceof Error ? `${e.name} ${(e as { code?: string }).code ?? ""}` : "알 수 없음");
    return json({ error: "지금은 모임을 불러올 수 없어요. 잠시 뒤 다시 시도해 주세요.", code: "unavailable" }, 503);
  }
}

export interface RoomContext { params: Promise<{ token: string }> }
/** 쿠키 경로에도 쓰이므로 우리가 만든 모양의 토큰만 받는다. */
export async function tokenOf(context: RoomContext) {
  const { token } = await context.params;
  if (!/^[\w-]{32}$/.test(token)) throw new RoomError("not_found", "없거나 이미 끝난 모임이에요.");
  return token;
}
export const bodyOf = (request: Request): Promise<unknown> => request.json().catch(() => null);
export const ipOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

// 쿠키는 그 모임의 API에만 전달된다.
const pathOf = (token: string) => `/api/rooms/${token}`;
export async function secrets() {
  const jar = await cookies();
  return { host: jar.get("host")?.value, member: jar.get("member")?.value };
}
export async function keep(token: string, role: Role, secret: string) {
  (await cookies()).set(role, secret, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: pathOf(token), maxAge: 400 * 86_400 });
}
export async function forget(token: string, role: Role) {
  (await cookies()).set(role, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: pathOf(token), maxAge: 0 });
}
