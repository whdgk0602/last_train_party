"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Station } from "../core/stations/catalog.ts";
import { api } from "./api.ts";
import { RoomForm } from "./RoomForm.tsx";

export function Home({ catalog }: { catalog: Station[] }) {
  const router = useRouter();
  return (
    <main>
      <h1 className="ask">우리, 몇 시에 일어나야 해?</h1>
      <p className="lead">각자 집까지 갈 수 있는 막차를 찾아 나갈 시각을 알려드려요.</p>
      <RoomForm catalog={catalog} submitLabel="모임 만들기" onSubmit={async (b) => { const { token } = await api<{ token: string }>("/api/rooms", "POST", b); router.push(`/m/${token}`); }} />
      <nav className="more"><Link href="/demo">데모 보기</Link><Link href="/solo">나 혼자 계산하기</Link></nav>
    </main>
  );
}
