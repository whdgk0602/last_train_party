import { fromTimetable } from "../core/departure/departure.ts";
import { clock, dateLabel, isNextDay } from "../core/service-day/format.ts";
import type { PlanView } from "../server/plan.ts";
import { JourneyMap } from "./JourneyMap.tsx";

export const STATUS_TEXT = {
  relaxed: "아직 여유 있어요", prepare: "슬슬 준비하세요", leave_now: "지금 출발하세요", missed: "계산된 지하철 막차를 타기 어려워요",
  passed: "입력한 시각이 지났어요", departed: "출발했어요", unavailable: "계산할 수 없어요",
};
export const REASON = {
  same_station: "모임 장소와 집 근처 역이 같아요. 지하철을 타지 않아도 돼요.",
  no_route: "지원하는 노선만으로는 갈 수 있는 경로가 없어요.",
  data_problem: "이 날짜에 쓸 수 있는 시간표가 없어요.",
};

/** 본인에게만 보이는 경로와 근거. solo는 혼자 쓰기라 볼 사람이 따로 없다. */
export function Route({ plan, walk, buffer, solo }: { plan?: PlanView; walk: number; buffer: number; solo?: boolean }) {
  if (plan && plan.status !== "ok") return null;
  const head = <div className="route-head"><h2>집까지 가는 길</h2>{!solo && <span className="note">나에게만 보여요</span>}</div>;
  if (!plan) return <section className="route">{head}<p className="lead">직접 입력한 시각이라 경로와 막차는 확인하지 않았어요.</p></section>;
  const leave = fromTimetable(plan.journey.legs[0].dep, walk, buffer);
  const early = plan.earlier && { ...fromTimetable(plan.earlier.legs[0].dep, walk, buffer), end: plan.earlier.legs.at(-1)! };
  return (
    <section className="route">
      {head}
      <JourneyMap journey={plan.journey} leave={{ sec: leave.leaveAtSec, walk, buffer }} />
      {early ? (
        <details>
          <summary>한 편 이른 경로는 {clock(early.leaveAtSec)}에 나가요<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5" /></svg></summary>
          <p className="arrive">{early.end.to}에 {isNextDay(early.end.arr) && "다음 날 "}{clock(early.end.arr)}에 도착해요</p>
          <JourneyMap journey={plan.earlier!} leave={{ sec: early.leaveAtSec, walk, buffer }} />
        </details>
      ) : <p className="none">이보다 한 편 이른 경로는 없어요.</p>}
      {plan.warnings.includes("estimated_transfer") && <p className="note">갈아타는 시간 중 공식 자료가 없는 곳은 추정했어요. 실제로는 더 걸릴 수 있어요.</p>}
      {plan.warnings.some((w) => w !== "estimated_transfer") && <p className="note">이 역의 일부 노선은 이 날 시간표가 없어서 빼고 계산했어요. 더 늦은 열차가 있을 수 있어요.</p>}
      <p className="note">지원하지 않는 노선이나 버스를 타면 더 늦게 갈 수도 있어요.</p>
    </section>
  );
}

export const DataNote = ({ dataDate }: { dataDate: string }) => <p className="note">{dateLabel(dataDate)}에 확인한 시간표예요. 연장 운행이나 지연은 반영하지 못해 실제와 다를 수 있어요.</p>;
