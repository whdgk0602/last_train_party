"use client";
import { dayTypeOf, serviceDateOf, type ServiceDay } from "../core/service-day/service-day.ts";
import type { Station } from "../core/stations/catalog.ts";
import { dateLabel } from "../core/service-day/format.ts";
import { lineColor } from "./lines.tsx";

export const LAST_DATE = "2027-12-31"; // 공휴일 목록이 있는 마지막 날
export const dayOf = (date: string): ServiceDay | undefined => { try { return dayTypeOf(date); } catch { return undefined; } };

export function DateField({ date, today, onChange }: { date: string; today: string; onChange(date: string): void }) {
  const day = date ? dayOf(date) : undefined;
  const pastMidnight = !!today && date === today && new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) !== today;
  return (
    <div className="field">
      <label htmlFor="date">날짜</label>
      <input id="date" type="date" value={date} min={today} max={LAST_DATE} onChange={(e) => onChange(e.target.value)} />
      {date && <p>{pastMidnight && "자정이 지났지만 "}{dateLabel(date)} 밤{day && `, ${day === "weekday" ? "평일" : "주말·공휴일"} 시간표`}</p>}
    </div>
  );
}
export const currentDate = () => serviceDateOf(new Date());

export function WalkField({ walk, onChange }: { walk: number; onChange(walk: number): void }) {
  const set = (n: number) => onChange(Math.min(60, Math.max(0, n)));
  return (
    <div className="field">
      <label htmlFor="walk">역까지 걷는 시간</label>
      <div className="stepper">
        <button type="button" aria-label="1분 줄이기" onClick={() => set(walk - 1)}>−</button>
        <input id="walk" inputMode="numeric" value={walk} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)} /><span>분</span>
        <button type="button" aria-label="1분 늘리기" onClick={() => set(walk + 1)}>+</button>
      </div>
    </div>
  );
}

export function BufferField({ buffer, onChange }: { buffer: number; onChange(buffer: number): void }) {
  return (
    <fieldset className="field">
      <legend>여유 시간</legend>
      <div className="choices">{[5, 10, 15].map((n) => <label key={n}><input type="radio" name="buffer" checked={buffer === n} onChange={() => onChange(n)} /><span>{n}분</span></label>)}</div>
    </fieldset>
  );
}

export function TextField({ id, label, value, max, placeholder, onChange }: { id: string; label: string; value: string; max: number; placeholder?: string; onChange(v: string): void }) {
  return <div className="field text-field"><label htmlFor={id}>{label}</label><input id={id} value={value} maxLength={max} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} /></div>;
}

export interface Side { label: string; station?: Station; onPick?(): void }
/** 역명판. onPick이 없는 쪽은 바꿀 수 없다. */
export function Sign({ sides }: { sides: Side[] }) {
  return (
    <div className={sides.length === 1 ? "sign one" : "sign"}>
      <div className="band" aria-hidden>{sides.map((s) => <i key={s.label} style={{ background: lineColor(s.station?.lines[0]) }} />)}</div>
      {sides.map((s) => {
        const name = s.station?.id;
        const inner = <><span>{s.label}</span><b className={name ? (name.length > 6 ? "long" : "") : "empty"}>{name ?? "역 고르기"}</b></>;
        return s.onPick ? <button key={s.label} type="button" className="side" onClick={s.onPick}>{inner}</button> : <div key={s.label} className="side">{inner}</div>;
      })}
    </div>
  );
}
export function ManualSign({ value, onChange, onBack }: { value: string; onChange(v: string): void; onBack(): void }) {
  return (
    <div className="sign solo">
      <label><span>나갈 시각</span><input type="time" value={value} onChange={(e) => onChange(e.target.value)} /></label>
      <button type="button" className="text" onClick={onBack}>역으로 계산하기</button>
    </div>
  );
}
