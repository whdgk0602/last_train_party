import type { Metadata } from "next";
import { Room } from "../../../components/Room.tsx";
import { readCatalog } from "../../../core/timetable/store.ts";

export const metadata: Metadata = { title: "막차모임", description: "몇 시에 나가야 막차를 탈 수 있는지 함께 확인해요.", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Room token={(await params).token} catalog={readCatalog()} />;
}
