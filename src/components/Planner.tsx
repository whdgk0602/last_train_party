"use client";
import { useEffect, useState } from "react";
import { fromManual, type Departure } from "../core/departure/departure.ts";
import type { Station } from "../core/stations/catalog.ts";
import type { PlanView } from "../server/plan.ts";
import { BufferField, currentDate, DateField, dayOf, LAST_DATE, ManualSign, Sign, WalkField } from "./fields.tsx";
import { Result } from "./Result.tsx";
import { StationPicker } from "./StationPicker.tsx";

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
  useEffect(() => { const d = currentDate(); setToday(d); setDate(d); }, []);

  const day = date ? dayOf(date) : undefined;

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

  return (
    <main>
      <h1 className="ask">나는 몇 시에 나가야 해?</h1>
      <p className="lead">혼자 확인할 때 써요. 입력한 내용은 저장하지 않아요.</p>
      <form onSubmit={submit} noValidate>
        {manual === undefined
          ? <Sign sides={[{ label: "지금 있는 곳", station: origin, onPick: () => setPicking("origin") }, { label: "집 근처", station: home, onPick: () => setPicking("home") }]} />
          : <ManualSign value={manual} onChange={setManual} onBack={() => { setManual(undefined); setError(""); }} />}
        <DateField date={date} today={today} onChange={setDate} />
        {manual === undefined && <><WalkField walk={walk} onChange={setWalk} /><BufferField buffer={buffer} onChange={setBuffer} /></>}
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
