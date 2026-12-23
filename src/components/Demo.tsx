"use client";
import Link from "next/link";
import { useState } from "react";
import { fromManual, fromTimetable, statusOf } from "../core/departure/departure.ts";
import type { MemberView } from "../core/gathering/gathering.ts";
import { dateLabel } from "../core/service-day/format.ts";
import type { PlanView } from "../server/plan.ts";
import { Board } from "./Board.tsx";
import { Details, Notes } from "./Details.tsx";

export interface DemoMember { nickname: string; plan?: PlanView; manual?: string }
const TIMES = ["22:40", "23:10", "23:22", "23:35"];

export function Demo({ date, walk, buffer, members }: { date: string; walk: number; buffer: number; members: DemoMember[] }) {
  const [time, setTime] = useState(TIMES[0]);
  const [departed, setDeparted] = useState(false);
  const nowSec = fromManual(time)!.leaveAtSec, me = members[0];
  const views = members.map((m, i): MemberView => {
    const d = m.manual ? fromManual(m.manual) : m.plan?.status === "ok" ? fromTimetable(m.plan.journey.legs[0].dep, walk, buffer) : undefined;
    return { id: m.nickname, nickname: m.nickname, leaveAtSec: d?.leaveAtSec, status: statusOf(d, nowSec, i === 0 && departed), manual: !!m.manual, mine: i === 0 };
  });
  return (
    <main className="room">
      <header><h1>수요일 밤 모임</h1><p>{dateLabel(date)} 밤, 을지로3가역에서</p></header>
      <fieldset className="clock"><legend>데모용 시각</legend>
        <div className="choices">{TIMES.map((t) => <label key={t}><input type="radio" name="time" checked={t === time} onChange={() => setTime(t)} /><span>{t}</span></label>)}</div>
        <p>샘플 모임이에요. 시각을 바꿔 보세요. 실제 모임에서는 현재 시각을 써요.</p>
      </fieldset>
      <Board members={views} nowSec={nowSec} />
      <section className="mine">
        <h2>내가 {me.nickname}라면</h2>
        <button type="button" className={departed ? "second wide" : "go"} aria-pressed={departed} onClick={() => setDeparted(!departed)}>{departed ? "출발 취소" : "출발했어요"}</button>
        <Details plan={me.plan} walk={walk} buffer={buffer} />
      </section>
      <Notes dataDate={me.plan!.dataDate} plan={me.plan} />
      <Link className="go link" href="/">모임 만들기</Link>
    </main>
  );
}
