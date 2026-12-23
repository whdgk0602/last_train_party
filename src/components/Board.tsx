import { missedWarning, names, summarize, unknownWarning, type MemberView } from "../core/gathering/gathering.ts";
import { clock, duration, isNextDay } from "../core/service-day/format.ts";
import { STATUS_TEXT } from "./Details.tsx";

/** 첫 출발과 참여자 목록. 실제 모임과 데모가 함께 쓴다. */
export function Board({ members, nowSec }: { members: MemberView[]; nowSec: number }) {
  const { first, next, unknown, missed } = summarize(members);
  const left = (m: MemberView) => (m.leaveAtSec === undefined ? 0 : m.leaveAtSec - nowSec);
  const rest = members.filter((m) => !first.includes(m as never) && !next.includes(m as never));
  return (
    <>
      <section className={`answer ${first[0]?.status ?? ""}`}>
        {first.length ? (
          <>
            <p className="status">{unknown.length ? "확인된 사람 중 첫 출발" : "첫 출발"}</p>
            <h2><span className="big">{clock(first[0].leaveAtSec)}</span><span>{names(first)}</span></h2>
            <p className="when">{isNextDay(first[0].leaveAtSec) && <span>자정이 지난 뒤</span>}{left(first[0]) > 0 && left(first[0]) < 43_200 && <strong>{duration(left(first[0]))} 남음</strong>}</p>
          </>
        ) : <h2 className="reason">{!members.length ? "아직 참여한 사람이 없어요" : members.every((m) => m.status === "departed") ? "모두 출발했어요" : "첫 출발 시각을 알 수 없어요"}</h2>}
        {unknown.length > 0 && <p className="warn">{unknownWarning(unknown)}</p>}
        {missed.length > 0 && <p className="warn">{missedWarning(missed)}</p>}
      </section>
      {members.length > 0 && (
        <ul className="people" aria-label="참여자">
          {[...first, ...next, ...rest].map((m) => (
            <li key={m.id} className={m.status}>
              <time>{m.leaveAtSec === undefined ? "모름" : clock(m.leaveAtSec)}</time>
              <div><b>{m.nickname}{m.mine && " (나)"}</b><p><span className="status">{STATUS_TEXT[m.status]}</span>{m.manual && <span>직접 입력</span>}</p></div>
              {left(m) > 0 && left(m) < 43_200 && m.status !== "departed" && <span className="left">{duration(left(m))}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
