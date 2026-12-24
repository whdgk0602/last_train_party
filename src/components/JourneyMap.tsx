import type { JourneyView } from "../server/plan.ts";
import { ENTRY_MINUTES } from "../core/departure/departure.ts";
import { clock, isNextDay, minutes } from "../core/service-day/format.ts";
import { lineColor } from "./line-colors.ts";

const Time = ({ sec }: { sec: number }) => <time>{clock(sec)}{isNextDay(sec) && <small>다음 날</small>}</time>;

/** 노선도처럼 위에서 아래로 읽는 일정. 왼쪽부터 시각, 노선 색 띠, 설명이다. */
export function JourneyMap({ journey, leave }: { journey: JourneyView; leave?: { sec: number; walk: number; buffer: number } }) {
  return (
    <ol className="map">
      {leave && (
        <li className="walk"><Time sec={leave.sec} /><span className="rail" aria-hidden />
          <div><b>나가기</b><p>여유 {leave.buffer}분, 역까지 {leave.walk}분, 승강장까지 {ENTRY_MINUTES}분(가정)</p></div></li>
      )}
      {journey.legs.map((l, i) => {
        const t = journey.transfers[i];
        return [
          <li key={`${i}b`} className="ride" style={{ "--line": lineColor(l.line) } as React.CSSProperties}><Time sec={l.dep} /><span className="rail" aria-hidden />
            <div><b>{l.from}</b><p>{l.line} {l.headsign}행 타기</p></div></li>,
          <li key={`${i}a`} className={t ? "change" : "home"}><Time sec={l.arr} /><span className="rail" aria-hidden />
            <div><b>{l.to}</b>{t ? <p>갈아타기 {minutes(t.appliedSec)}분{t.estimated && "(추정)"}, 남는 시간 {Math.floor(t.slackSec / 60)}분</p> : <p>도착</p>}</div></li>,
        ];
      })}
    </ol>
  );
}
