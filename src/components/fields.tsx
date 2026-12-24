"use client";
import type { ReactNode } from "react";
import { dayTypeOf, serviceDateOf, type ServiceDay } from "../core/service-day/service-day.ts";
import type { Station } from "../core/stations/catalog.ts";
import { dateLabel } from "../core/service-day/format.ts";
import { Lines } from "./lines.tsx";

export const LAST_DATE = "2027-12-31"; // 공휴일 목록이 있는 마지막 날
export const dayOf = (date: string): ServiceDay | undefined => { try { return dayTypeOf(date); } catch { return undefined; } };
export const currentDate = () => serviceDateOf(new Date());

/** 어느 입력창이 잘못됐는지. at이 없으면 버튼 위에 보여준다. */
export interface FormError { at?: string; text: string }
interface Common { id: string; label: string; error?: FormError }
const marks = (id: string, error?: FormError) => (error?.at === id ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {});
const Fault = ({ id, error }: { id: string; error?: FormError }) => (error?.at === id ? <p className="error" id={`${id}-error`} role="alert">{error.text}</p> : null);

export function TextField({ id, label, value, max, placeholder, error, onChange }: Common & { value: string; max: number; placeholder?: string; onChange(v: string): void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}<span className="limit"> · {max}자까지</span></label>
      <input className="box" id={id} value={value} maxLength={max} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} {...marks(id, error)} />
      <Fault id={id} error={error} />
    </div>
  );
}

/** 누르면 역 고르기 화면이 열린다. */
export function StationField({ id, label, station, error, onPick }: Common & { station?: Station; onPick(): void }) {
  return (
    <div className="field">
      <span className="label" id={`${id}-label`}>{label}</span>
      <button type="button" className={station ? "box pick" : "box pick empty"} id={id} aria-labelledby={`${id}-label ${id}`} onClick={onPick} {...marks(id, error)}>
        <span className="name">{station?.id ?? "역 고르기"}</span>
        {station && <Lines lines={station.lines} />}
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4l6 6-6 6" /></svg>
      </button>
      <Fault id={id} error={error} />
    </div>
  );
}

export function TimeField({ id, label, value, hint, error, onChange }: Common & { value: string; hint?: string; onChange(v: string): void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input className="box" id={id} type="time" value={value} onChange={(e) => onChange(e.target.value)} {...marks(id, error)} />
      {hint && <p className="note">{hint}</p>}
      <Fault id={id} error={error} />
    </div>
  );
}

export function DateField({ date, today, onChange }: { date: string; today: string; onChange(date: string): void }) {
  return <div className="field"><label htmlFor="date">날짜</label><input className="box" id="date" type="date" value={date} min={today} max={LAST_DATE} onChange={(e) => onChange(e.target.value)} /></div>;
}
export function DateNote({ date, today }: { date: string; today: string }) {
  if (!date) return null;
  const day = dayOf(date);
  const pastMidnight = !!today && date === today && new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) !== today;
  return <p className="note under">{pastMidnight && "자정이 지났지만 "}{dateLabel(date)} 밤{day && `, ${day === "weekday" ? "평일" : "주말·공휴일"} 시간표`}</p>;
}

export function WalkField({ walk, onChange }: { walk: number; onChange(walk: number): void }) {
  const set = (n: number) => onChange(Math.min(60, Math.max(0, n)));
  return (
    <div className="field">
      <label htmlFor="walk">역까지 걷는 시간</label>
      <div className="box stepper">
        <button type="button" aria-label="1분 줄이기" onClick={() => set(walk - 1)}>−</button>
        <span><input id="walk" inputMode="numeric" value={walk} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)} />분</span>
        <button type="button" aria-label="1분 늘리기" onClick={() => set(walk + 1)}>+</button>
      </div>
    </div>
  );
}

/** 하나만 고르는 단추 묶음 */
export function Choices<T extends string | number>({ name, value, options, onChange }: { name: string; value: T; options: [T, ReactNode][]; onChange(v: T): void }) {
  return <div className="choices">{options.map(([v, label]) => <label key={v}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /><span>{label}</span></label>)}</div>;
}
export function BufferField({ buffer, onChange }: { buffer: number; onChange(buffer: number): void }) {
  return <fieldset className="field"><legend>여유 시간</legend><Choices name="buffer" value={buffer} options={[5, 10, 15].map((n) => [n, `${n}분`])} onChange={onChange} /></fieldset>;
}
