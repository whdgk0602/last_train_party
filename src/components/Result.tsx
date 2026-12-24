"use client";
import { useEffect, useState } from "react";
import { fromTimetable, serviceSecondsAt, statusOf, type Departure } from "../core/departure/departure.ts";
import type { PlanView } from "../server/plan.ts";
import { clock, dateLabel, duration, isNextDay } from "../core/service-day/format.ts";
import { Brand } from "./Brand.tsx";
import { DataNote, Route, STATUS_TEXT } from "./Details.tsx";
import { Notice } from "./Notice.tsx";

const NO_PLAN = {
  same_station: ["두 역이 같아요", "지하철을 타지 않아도 돼요."],
  no_route: ["갈 수 있는 경로가 없어요", "지원하는 노선만으로는 집 근처 역까지 갈 수 없어요."],
  data_problem: ["시간표가 없는 날이에요", "이 날짜에 쓸 수 있는 시간표가 없어요."],
};

interface Props { date: string; walk: number; buffer: number; from?: string; to?: string; plan?: PlanView; manual?: Departure; onEdit(): void; onManual(): void }

/** 혼자 쓰기의 결과 */
export function Result({ date, walk, buffer, from, to, plan, manual, onEdit, onManual }: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);

  if (plan?.status === "unavailable") {
    const same = plan.reason === "same_station", [title, text] = NO_PLAN[plan.reason];
    return (
      <Notice title={title} text={text}>
        {!same && <button type="button" className="go" onClick={onManual}>나갈 시각 직접 입력</button>}
        <button type="button" className={same ? "go" : "second"} onClick={onEdit}>다시 계산하기</button>
      </Notice>
    );
  }
  const departure = manual ?? fromTimetable(plan!.journey.legs[0].dep, walk, buffer);
  const nowSec = serviceSecondsAt(now, date), left = departure.leaveAtSec - nowSec;
  const status = statusOf(departure, nowSec, false);

  return (
    <>
      <Brand wide><button type="button" className="second compact" onClick={onEdit}>다시 계산하기</button></Brand>
      <div className="handrail" aria-hidden />
      <main className="room solo">
        <header className="sheet-head on-phone"><p>나갈 시각</p><button type="button" className="close" onClick={onEdit}>닫기</button></header>
        <div className="cols">
          <div className="col">
            <div className="top">
              <section className="first">
                <p className="what">{dateLabel(date)} 밤{isNextDay(departure.leaveAtSec) && ", 자정이 지난 뒤"}{manual ? ", 직접 입력한 시각" : <span>{from}에서 {to}까지</span>}</p>
                <h1>
                  <span className="time"><time>{clock(departure.leaveAtSec)}</time></span>
                  <span className="last"><span>에 나가요 </span><span className="remain">{left > 0 && left < 43_200 && `${duration(left)} 남음`}</span></span>
                </h1>
                <p className={`state ${status}`} role="status">{STATUS_TEXT[status]}</p>
                {status === "missed" && <p className="warn">버스나 택시 같은 다른 방법을 확인해 주세요.</p>}
              </section>
              <a className="second" href={`/api/calendar/solo?date=${date}&at=${departure.leaveAtSec}`}>캘린더에 추가</a>
              {plan && <DataNote dataDate={plan.dataDate} />}
            </div>
          </div>
          <div className="col"><Route plan={plan} walk={walk} buffer={buffer} solo /></div>
        </div>
      </main>
    </>
  );
}
