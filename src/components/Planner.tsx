"use client";
import { useEffect, useState } from "react";
import { fromManual, type Departure } from "../core/departure/departure.ts";
import { dayTypeOf, serviceDateOf, type ServiceDay } from "../core/service-day/service-day.ts";
import type { Station } from "../core/stations/catalog.ts";
import type { PlanView } from "../server/plan.ts";
import { dateLabel } from "./clock.ts";
import { lineColor } from "./lines.tsx";
import { Result } from "./Result.tsx";
import { StationPicker } from "./StationPicker.tsx";

const LAST_DATE = "2027-12-31"; // 공휴일 목록이 있는 마지막 날
const dayOf = (date: string): ServiceDay | undefined => { try { return dayTypeOf(date); } catch { return undefined; } };
type Shown = { plan?: PlanView; manual?: Departure };

export function Planner({ catalog }: { catalog: Station[] }) {
  const [today, setToday] = useState("");
  const [date, setDate] = useState("");
  const [origin, setOrigin] = useState<Station>();
  const [home, setHome] = useState<Station>();
  const [walk, setWalk] = useState(10);
  const [buffer, setBuffer] = useState(10);
  const [picking, setPicking] = useState<"origin" | "home">();
  const [manual, setManual] = useState<string>(); // undefined면 역으로 계산한다
  const [shown, setShown] = useState<Shown>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 미리 만들어 둔 페이지에 옛 날짜가 남지 않게 브라우저에서 정한다.
  useEffect(() => { const d = serviceDateOf(new Date()); setToday(d); setDate(d); }, []);

  const day = date ? dayOf(date) : undefined;
  const afterMidnight = !!today && new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) !== today && date === today;

  function show(next: Shown) { setShown(next); window.scrollTo(0, 0); }
  function toManual() { setPicking(undefined); setShown(undefined); setError(""); setManual((m) => m ?? ""); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!date || date < today || date > LAST_DATE) return setError("오늘부터 2027년 말까지의 날짜를 골라주세요.");
    if (manual !== undefined) {
      const m = fromManual(manual);
      return m ? show({ manual: m }) : setError("나갈 시각을 입력해 주세요.");
    }
    if (!origin || !home) return setError(!origin ? "지금 있는 곳의 역을 골라주세요." : "집 근처 역을 골라주세요.");
    setBusy(true);
    try {
      const res = await fetch("/api/last-train", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ origin: origin.id, home: home.id, date }), signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error();
      show({ plan: await res.json() });
    } catch {
      setError("막차를 계산하지 못했어요. 인터넷 연결을 확인하고 다시 눌러주세요.");
    } finally { setBusy(false); }
  }

  if (shown) return <Result date={date} walk={walk} buffer={buffer} {...shown} onEdit={() => setShown(undefined)} onManual={toManual} />;

  const side = (which: "origin" | "home", label: string, s?: Station) => (
    <button type="button" className="side" onClick={() => setPicking(which)}>
      <span>{label}</span><b className={s ? (s.id.length > 6 ? "long" : "") : "empty"}>{s?.id ?? "역 고르기"}</b>
    </button>
  );

  return (
    <main>
      <h1 className="ask">우리, 몇 시에 일어나야 해?</h1>
      <p className="lead">집까지 갈 수 있는 막차를 찾아 나갈 시각을 알려드려요.</p>
      <form onSubmit={submit} noValidate>
        {manual === undefined ? (
          <div className="sign">
            <div className="band" aria-hidden><i style={{ background: lineColor(origin?.lines[0]) }} /><i style={{ background: lineColor(home?.lines[0]) }} /></div>
            {side("origin", "지금 있는 곳", origin)}{side("home", "집 근처", home)}
          </div>
        ) : (
          <div className="sign solo">
            <label><span>나갈 시각</span><input type="time" value={manual} onChange={(e) => setManual(e.target.value)} /></label>
            <button type="button" className="text" onClick={() => { setManual(undefined); setError(""); }}>역으로 계산하기</button>
          </div>
        )}

        <div className="field">
          <label htmlFor="date">날짜</label>
          <input id="date" type="date" value={date} min={today} max={LAST_DATE} onChange={(e) => setDate(e.target.value)} />
          {date && <p>{afterMidnight ? `자정이 지났지만 ${dateLabel(date)} 밤` : `${dateLabel(date)} 밤`}{day && `, ${day === "weekday" ? "평일" : "주말·공휴일"} 시간표`}</p>}
        </div>
        {manual === undefined && (
          <>
            <div className="field">
              <label htmlFor="walk">역까지 걷는 시간</label>
              <div className="stepper">
                <button type="button" aria-label="1분 줄이기" onClick={() => setWalk(Math.max(0, walk - 1))}>−</button>
                <input id="walk" inputMode="numeric" value={walk} onChange={(e) => setWalk(Math.min(60, Number(e.target.value.replace(/\D/g, "")) || 0))} /><span>분</span>
                <button type="button" aria-label="1분 늘리기" onClick={() => setWalk(Math.min(60, walk + 1))}>+</button>
              </div>
            </div>
            <fieldset className="field">
              <legend>여유 시간</legend>
              <div className="choices">{[5, 10, 15].map((n) => <label key={n}><input type="radio" name="buffer" checked={buffer === n} onChange={() => setBuffer(n)} /><span>{n}분</span></label>)}</div>
            </fieldset>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="go" disabled={busy || !date}>{busy ? "계산 중" : "나갈 시각 보기"}</button>
      </form>
      {picking && (
        <StationPicker key={picking} title={picking === "origin" ? "지금 있는 곳의 역" : "집 근처 역"} catalog={catalog} day={day} withNearby={picking === "origin"}
          onClose={() => setPicking(undefined)} onManual={toManual}
          onPick={(s, minutes) => { if (picking === "origin") { setOrigin(s); if (minutes) setWalk(Math.min(60, minutes)); } else setHome(s); setPicking(undefined); setError(""); }} />
      )}
    </main>
  );
}
