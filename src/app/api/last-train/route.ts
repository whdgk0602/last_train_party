import { planFor } from "../../../server/plan.ts";

// 집 근처 역이 주소나 접속 기록에 남지 않도록 GET이 아닌 POST로 받는다.
export async function POST(request: Request) {
  const result = planFor(await request.json().catch(() => null));
  return Response.json(result, { status: "error" in result ? 400 : 200, headers: { "Cache-Control": "no-store" } });
}
