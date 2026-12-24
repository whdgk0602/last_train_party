"use client";
import Link from "next/link";
import { useState } from "react";
import { fromManual, fromTimetable, statusOf } from "../core/departure/departure.ts";
import { shareText, type MemberView } from "../core/gathering/gathering.ts";
import type { PlanView } from "../server/plan.ts";
import { copy } from "./api.ts";
import { Brand } from "./Brand.tsx";
import { Choices } from "./fields.tsx";
import { Gathering, RoomHeader } from "./Gathering.tsx";
import { useToast } from "./Toast.tsx";

export interface DemoMember { nickname: string; plan?: PlanView; manual?: string }
const TIMES = ["22:40", "23:10", "23:22", "23:35"], TITLE = "수요일 밤 모임";

export function Demo({ date, walk, buffer, members }: { date: string; walk: number; buffer: number; members: DemoMember[] }) {
  const [time, setTime] = useState(TIMES[0]);
  const [departed, setDeparted] = useState(false);
  const { say, toast } = useToast();
  const nowSec = fromManual(time)!.leaveAtSec, me = members[0];
  const views = members.map((m, i): MemberView => {
    const d = m.manual ? fromManual(m.manual) : m.plan?.status === "ok" ? fromTimetable(m.plan.journey.legs[0].dep, walk, buffer) : undefined;
    return { id: m.nickname, nickname: m.nickname, leaveAtSec: d?.leaveAtSec, status: statusOf(d, nowSec, i === 0 && departed), manual: !!m.manual, mine: i === 0 };
  });
  // 휴대폰에서는 제목 아래, PC에서는 맨 위 줄 아래에 놓인다. 둘 중 하나만 보인다.
  const demoClock = (place: string) => (
    <fieldset className="clock"><legend>데모용 시각</legend>
      <Choices<string> name={`time-${place}`} value={time} options={TIMES.map((t) => [t, t])} onChange={setTime} />
      <p><b>샘플 모임이에요. 시각을 바꿔 보세요.</b> <span>실제 모임에서는 현재 시각을 써요.</span></p>
    </fieldset>
  );
  return (
    <>
      <Brand wide><Link className="go compact" href="/">모임 만들기</Link></Brand>
      <div className="strip on-pc">{demoClock("pc")}</div>
      <div className="handrail" aria-hidden />
      <main className="room">
        <Gathering header={<RoomHeader title={TITLE} date={date} origin="을지로3가" />} notice={<div className="on-phone">{demoClock("phone")}</div>}
          members={views} nowSec={nowSec} plan={me.plan} walk={walk} buffer={buffer} dataDate={me.plan!.dataDate} onDeparted={setDeparted}
          onCopy={async () => say((await copy(shareText(TITLE, views))) ? "결과를 복사했어요. 톡방에 붙여 넣어 주세요." : "복사하지 못했어요.")} />
        <Link className="go on-phone" href="/">모임 만들기</Link>
      </main>
      {toast}
    </>
  );
}
