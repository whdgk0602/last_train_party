"use client";
import { useEffect, useState } from "react";
import { fromTimetable, serviceSecondsAt, statusOf, type Departure, type Status } from "../core/departure/departure.ts";
import type { PlanView } from "../server/plan.ts";
import { clock, dateLabel, duration, isNextDay } from "./clock.ts";
import { JourneyMap } from "./JourneyMap.tsx";

const TEXT: Record<Status, string> = {
  relaxed: "아직 여유 있어요", prepare: "슬슬 준비하세요", leave_now: "지금 출발하세요", missed: "계산된 지하철 막차를 타기 어려워요",
  passed: "입력한 시각이 지났어요", departed: "출발했어요", unavailable: "계산할 수 없어요",
};
const REASON = {
  same_station: "지금 있는 역과 집 근처 역이 같아요. 지하철을 타지 않아도 돼요.",
  no_route: "지원하는 노선만으로는 갈 수 있는 경로가 없어요.",
  data_problem: "이 날짜에 쓸 수 있는 시간표가 없어요.",
};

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
  const earlier = ok?.earlier && fromTimetable(ok.earlier.legs[0].dep, walk, buffer);

  return (
    <main className="result">
      <section className={`answer ${status}`}>
        <p className="status" role="status">{TEXT[status]}</p>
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

      {ok && departure && <JourneyMap journey={ok.journey} leave={{ sec: departure.leaveAtSec, walk, buffer }} />}
      {manual && <p className="hint">직접 입력한 시각이라 경로와 막차는 확인하지 않았어요.</p>}

      {ok && (earlier
        ? <details><summary>한 편 이른 경로는 {clock(earlier.leaveAtSec)}에 나가요</summary><JourneyMap journey={ok.earlier!} leave={{ sec: earlier.leaveAtSec, walk, buffer }} /></details>
        : <p className="hint">이보다 한 편 이른 경로는 없어요.</p>)}

      <div className="actions">
        {departure && <button type="button" className="second" aria-pressed={departed} onClick={() => setDeparted(!departed)}>{departed ? "출발 취소" : "출발했어요"}</button>}
        <button type="button" className="second" onClick={onEdit}>다시 고르기</button>
      </div>

      {ok && (
        <ul className="notes">
          {ok.warnings.includes("estimated_transfer") && <li>갈아타는 시간 중 공식 자료가 없는 곳은 추정했어요. 실제로는 더 걸릴 수 있어요.</li>}
          {ok.warnings.some((w) => w !== "estimated_transfer") && <li>이 역의 일부 노선은 이 날 시간표가 없어서 빼고 계산했어요. 더 늦은 열차가 있을 수 있어요.</li>}
          <li>지원하지 않는 노선이나 버스를 타면 더 늦게 갈 수도 있어요.</li>
          <li>{dateLabel(ok.dataDate)}에 확인한 시간표예요. 연장 운행이나 지연은 반영하지 못해 실제와 다를 수 있어요.</li>
        </ul>
      )}
    </main>
  );
}
