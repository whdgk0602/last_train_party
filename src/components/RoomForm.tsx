"use client";
import { useEffect, useState } from "react";
import type { Station } from "../core/stations/catalog.ts";
import type { RoomInfo } from "../server/rooms.ts";
import { currentDate, DateField, dayOf, Sign, TextField, WalkField } from "./fields.tsx";
import { StationPicker } from "./StationPicker.tsx";

/** 모임을 만들거나 방장이 고칠 때 쓴다. */
export function RoomForm({ catalog, initial, submitLabel, onSubmit }: { catalog: Station[]; initial?: RoomInfo; submitLabel: string; onSubmit(info: RoomInfo): Promise<void> }) {
  const [today, setToday] = useState("");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [date, setDate] = useState(initial?.date ?? "");
  const [origin, setOrigin] = useState(() => catalog.find((s) => s.id === initial?.origin));
  const [walk, setWalk] = useState(initial?.walk ?? 10);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 미리 만들어 둔 페이지에 옛 날짜가 남지 않게 브라우저에서 정한다.
  useEffect(() => { const d = currentDate(); setToday(d); setDate((v) => v || d); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!origin) return setError("모임 장소에서 가까운 역을 골라주세요.");
    setBusy(true);
    try { await onSubmit({ title, date, origin: origin.id, walk }); } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      <Sign sides={[{ label: "모임 장소", station: origin, onPick: () => setPicking(true) }]} />
      <TextField id="title" label="모임 이름" value={title} max={30} placeholder="없어도 돼요" onChange={setTitle} />
      <DateField date={date} today={today} onChange={setDate} />
      <WalkField walk={walk} onChange={setWalk} />
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="go" disabled={busy || !date}>{busy ? "저장 중" : submitLabel}</button>
      {picking && (
        <StationPicker title="모임 장소의 역" catalog={catalog} day={date ? dayOf(date) : undefined} withNearby onClose={() => setPicking(false)}
          onPick={(s, minutes) => { setOrigin(s); if (minutes) setWalk(Math.min(60, minutes)); setPicking(false); setError(""); }} />
      )}
    </form>
  );
}
