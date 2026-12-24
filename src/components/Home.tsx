"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Station } from "../core/stations/catalog.ts";
import { api } from "./api.ts";
import { Brand } from "./Brand.tsx";
import { RoomForm } from "./RoomForm.tsx";
import { Seat } from "./Seat.tsx";

const SEATS = 9, STANDING = 2; // 휴대폰에서는 앞의 다섯 자리만 보인다

export function Home({ catalog }: { catalog: Station[] }) {
  const router = useRouter();
  return (
    <>
      <Brand home />
      <div className="handrail" aria-hidden><div className="bench hero">{Array.from({ length: SEATS }, (_, i) => <Seat key={i} look={i === STANDING ? "leave_now" : "relaxed"} first={i === STANDING} />)}</div></div>
      <main className="page split">
        <div className="intro">
          <h1 className="ask">우리, 몇 시에 <span>일어나야 해?</span></h1>
          <p className="lead">각자 집까지 갈 수 있는 막차를 찾아 나갈 시각을 알려드려요.</p>
        </div>
        <RoomForm catalog={catalog} submitLabel="모임 만들기" onSubmit={async (b) => { const { token } = await api<{ token: string }>("/api/rooms", "POST", b); router.push(`/m/${token}`); }} />
        <nav className="more"><Link href="/demo">데모 보기</Link><Link href="/solo">나 혼자 계산하기</Link></nav>
      </main>
    </>
  );
}
