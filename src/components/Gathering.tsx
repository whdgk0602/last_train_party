import type { ReactNode } from "react";
import type { MemberView } from "../core/gathering/gathering.ts";
import { clock, dateLabel } from "../core/service-day/format.ts";
import type { PlanView } from "../server/plan.ts";
import { Benches, Lead, People } from "./Board.tsx";
import { DataNote, REASON, Route, STATUS_TEXT } from "./Details.tsx";

export function RoomHeader({ title, date, origin, joining, children }: { title: string; date: string; origin: string; joining?: boolean; children?: ReactNode }) {
  const Title = joining ? "p" : "h1";
  return <header className="room-head"><div><Title className="title">{title}</Title><p>{dateLabel(date)} 밤, {origin}{origin.endsWith("역") ? "" : "역"}에서</p></div>{children}</header>;
}

interface Props {
  header: ReactNode; notice?: ReactNode; members: MemberView[]; nowSec: number;
  plan?: PlanView; walk: number; buffer: number; dataDate: string;
  onDeparted(departed: boolean): void; onCopy(): void;
}

/** 참여한 사람이 보는 모임 화면. 실제 모임과 데모가 함께 쓴다. 휴대폰에서는 한 줄로, PC에서는 두 칸으로 놓인다. */
export function Gathering({ header, notice, members, nowSec, plan, walk, buffer, dataDate, onDeparted, onCopy }: Props) {
  const mine = members.find((m) => m.mine)!, departed = mine.status === "departed";
  return (
    <div className="cols">
      <div className="col">
        <div className="top">
          {header}{notice}
          <Lead members={members} nowSec={nowSec} />
          <section className="mine">
            <div className={`line-up ${mine.status}`}><h2>{mine.leaveAtSec !== undefined ? `나는 ${clock(mine.leaveAtSec)}에 나가요` : "내 나갈 시각을 계산하지 못했어요"}</h2><p>{STATUS_TEXT[mine.status]}{mine.manual && " · 직접 입력"}</p></div>
            {plan?.status === "unavailable" && <p className="note">{REASON[plan.reason]}{plan.reason !== "same_station" && " 내 정보 바꾸기에서 나갈 시각을 직접 입력할 수 있어요."}</p>}
            <button type="button" className={departed ? "undo" : "go"} aria-pressed={departed} onClick={() => onDeparted(!departed)}>{departed ? "출발 취소" : "출발했어요"}</button>
          </section>
        </div>
        <div className="list">
          <People members={members} nowSec={nowSec} />
          <button type="button" className="second" onClick={onCopy}>결과 복사</button>
          <DataNote dataDate={dataDate} />
        </div>
      </div>
      <div className="col">
        <Benches members={members} />
        <Route plan={plan} walk={walk} buffer={buffer} />
      </div>
    </div>
  );
}
