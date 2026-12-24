import { missedWarning, names, summarize, unknownWarning, type MemberView } from "../core/gathering/gathering.ts";
import { clock, duration, isNextDay } from "../core/service-day/format.ts";
import { STATUS_TEXT } from "./Details.tsx";
import { Seat, type SeatLook } from "./Seat.tsx";
import { benches, groups } from "./seating.ts";

/** 남은 시간. 지났거나 12시간 넘게 남았으면 보여주지 않는다. */
const remain = (sec: number | undefined, nowSec: number) => (sec !== undefined && sec > nowSec && sec - nowSec < 43_200 ? duration(sec - nowSec) : "");

/** 누가 몇 시에 먼저 일어나는지 */
export function Lead({ members, nowSec }: { members: MemberView[]; nowSec: number }) {
  const { first, unknown, missed } = summarize(members);
  const left = first.length ? remain(first[0].leaveAtSec, nowSec) : "";
  return (
    <section className="first">
      {first.length ? (
        <>
          <p className="what">{unknown.length ? "확인된 사람 중 첫 출발" : "첫 출발"}{isNextDay(first[0].leaveAtSec) && ", 자정이 지난 뒤"}</p>
          <h2>
            <span className={first.length > 1 ? "who many" : "who"}>{names(first)} 님이 </span>
            <span className="time"><time>{clock(first[0].leaveAtSec)}</time><small>에 </small></span>
            <span className="last"><span>먼저 일어나요 </span><span className="remain">{first[0].status === "leave_now" ? STATUS_TEXT.leave_now : left && `${left} 남음`}</span></span>
          </h2>
        </>
      ) : <h2 className="over">{members.every((m) => m.status === "departed") ? "모두 출발했어요" : "첫 출발 시각을 알 수 없어요"}</h2>}
      {unknown.length > 0 && <p className="warn">{unknownWarning(unknown)}</p>}
      {missed.length > 0 && <p className="warn">{missedWarning(missed)}</p>}
    </section>
  );
}

interface Place { key: string; look: SeatLook; name?: string; time?: string; first?: boolean }
const VACANT = 3;

/** 좌석 그림. 같은 내용이 참여자 목록에 글자로 있어서 화면 낭독기에서는 건너뛴다. joining이면 맨 앞에 내 자리를 비워 둔다. */
export function Benches({ members, joining }: { members: MemberView[]; joining?: boolean }) {
  const { first, next } = summarize(members);
  const rest = members.filter((m) => !first.includes(m as never) && !next.includes(m as never));
  const places: Place[] = [...first, ...next, ...rest].map((m) => ({ key: m.id, look: m.status, name: m.nickname, time: m.leaveAtSec === undefined ? "모름" : clock(m.leaveAtSec), first: first.includes(m as never) }));
  if (joining) places.unshift({ key: "you", look: "you", name: "나", first: true });
  if (!members.length) for (let i = 0; i < VACANT; i++) places.push({ key: `vacant-${i}`, look: "vacant" });
  return (
    <div className="benches" aria-hidden>
      {benches(places).map((row) => (
        <div key={row[0].key} className={row.length > 5 ? "bench small" : "bench"}>
          {row.map((p) => <div key={p.key} className={`place ${p.look}${p.first ? " lead" : ""}`}><Seat look={p.look} first={p.first} />{p.name && <b>{p.name}</b>}{p.time && <span>{p.time}</span>}</div>)}
        </div>
      ))}
    </div>
  );
}

export function People({ members, nowSec }: { members: MemberView[]; nowSec: number }) {
  return (
    <section className="people" aria-label="참여자">
      {groups(members).map((g) => (
        <div key={g.status} className={g.status}>
          <h2 id={`status-${g.status}`}>{STATUS_TEXT[g.status]}</h2>
          <ul aria-labelledby={`status-${g.status}`}>
            {g.members.map((m) => {
              const tag = [m.leaveAtSec !== undefined && isNextDay(m.leaveAtSec) && "다음 날", m.manual && "직접 입력"].filter(Boolean).join(" · ");
              return (
                <li key={m.id}>
                  <time>{m.leaveAtSec === undefined ? "모름" : clock(m.leaveAtSec)}</time>
                  <span className="name">{m.nickname}{m.mine && " (나)"}{tag && <small>{tag}</small>}</span>
                  {m.status !== "departed" && <span className="left">{remain(m.leaveAtSec, nowSec)}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
