import type { Metadata } from "next";
import { Demo, type DemoMember } from "../../components/Demo.tsx";
import { planFor } from "../../server/plan.ts";

export const metadata: Metadata = { title: "데모 | 막차모임" };
const DATE = "2026-12-23";
const plan = (home: string) => {
  const r = planFor({ origin: "을지로3가", home, date: DATE });
  if ("error" in r) throw new Error(r.error);
  return r;
};

/** DB 없이 빌드할 때 실제 엔진으로 만든다. */
export default function Page() {
  const members: DemoMember[] = [{ nickname: "민수", plan: plan("광교") }, { nickname: "지연", plan: plan("대화") }, { nickname: "현우", plan: plan("도봉산") }, { nickname: "수빈", manual: "23:40" }];
  return <Demo date={DATE} walk={10} buffer={10} members={members} />;
}
