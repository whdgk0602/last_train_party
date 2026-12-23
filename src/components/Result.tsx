"use client";
import { useEffect, useState } from "react";
import { fromTimetable, serviceSecondsAt, statusOf, type Departure } from "../core/departure/departure.ts";
import type { PlanView } from "../server/plan.ts";
import { clock, dateLabel, duration, isNextDay } from "../core/service-day/format.ts";
import { Details, Notes, REASON, STATUS_TEXT } from "./Details.tsx";

interface Props { date: string; walk: number; buffer: number; plan?: PlanView; manual?: Departure; onEdit(): void; onManual(): void }

export function Result({ date, walk, buffer, plan, manual, onEdit, onManual }: Props) {
  const [now, setNow] = useState(() => new Date());
  const [departed, setDeparted] = useState(false);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);

  const ok = plan?.status === "ok" ? plan : undefined;
  const departure = manual ?? (ok && fromTimetable(ok.journey.legs[0].dep, walk, buffer));
  const nowSec = serviceSecondsAt(now, date);
  const status = statusOf(departure, nowSec, departed);
  const left = departure ? departure.leaveAtSec - nowSec : 0;

  return (
    <main className="result">
      <section className={`answer ${status}`}>
        <p className="status" role="status">{STATUS_TEXT[status]}</p>
        {departure ? (
          <>
            <h1><span className="big">{clock(departure.leaveAtSec)}</span><span>에 나가세요</span></h1>
            <p className="when">{dateLabel(date)} 밤{isNextDay(departure.leaveAtSec) && ", 자정이 지난 뒤"}{left > 0 && left < 43_200 && !departed && <strong>{duration(left)} 남음</strong>}</p>
            {status === "missed" && <p>버스나 택시 같은 다른 방법을 확인해 주세요.</p>}
          </>
        ) : plan?.status === "unavailable" && (
          <><h1 className="reason">{REASON[plan.reason]}</h1>{plan.reason !== "same_station" && <button type="button" className="second" onClick={onManual}>나갈 시각 직접 입력</button>}</>
        )}
      </section>

      {departure && <Details plan={plan} walk={walk} buffer={buffer} />}

      <div className="actions">
        {departure && <button type="button" className="second" aria-pressed={departed} onClick={() => setDeparted(!departed)}>{departed ? "출발 취소" : "출발했어요"}</button>}
        <button type="button" className="second" onClick={onEdit}>다시 고르기</button>
      </div>

      {ok && <Notes dataDate={ok.dataDate} plan={ok} />}
    </main>
  );
}
