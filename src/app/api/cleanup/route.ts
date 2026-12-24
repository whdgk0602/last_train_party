import { createHash, timingSafeEqual } from "node:crypto";
import { json, respond } from "../../../server/http.ts";
import { deleteExpired } from "../../../server/rooms.ts";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Vercel 예약 작업(vercel.json)이 하루 한 번 부른다. CRON_SECRET이 없으면 아무도 부를 수 없다. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) return json({ error: "권한이 없어요.", code: "forbidden" }, 401);
  return respond(() => deleteExpired(new Date()));
}
