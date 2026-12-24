"use client";
import { useEffect, useState } from "react";
import type { Station } from "../core/stations/catalog.ts";
import type { RoomInfo } from "../server/rooms.ts";
import { currentDate, DateField, DateNote, dayOf, StationField, TextField, WalkField, type FormError } from "./fields.tsx";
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
  const [error, setError] = useState<FormError>();
  // 미리 만들어 둔 페이지에 옛 날짜가 남지 않게 브라우저에서 정한다.
  useEffect(() => { const d = currentDate(); setToday(d); setDate((v) => v || d); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!origin) return setError({ at: "origin", text: "모임 장소에서 가까운 역을 골라주세요." });
    setBusy(true);
    try { await onSubmit({ title, date, origin: origin.id, walk }); } catch (err) { setError({ text: (err as Error).message }); setBusy(false); }
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="pair wide">
        <StationField id="origin" label="모임 장소" station={origin} error={error} onPick={() => setPicking(true)} />
        <TextField id="title" label="모임 이름" value={title} max={30} placeholder="없어도 돼요" onChange={setTitle} />
      </div>
      <div className="pair">
        <DateField date={date} today={today} onChange={setDate} />
        <WalkField walk={walk} onChange={setWalk} />
      </div>
      <DateNote date={date} today={today} />
      {initial && <p className="note">바꾸면 모든 사람의 나갈 시각을 다시 계산해요. 직접 입력한 시각은 그대로예요.</p>}
      {error && !error.at && <p className="error" role="alert">{error.text}</p>}
      <button type="submit" className="go" disabled={busy || !date}>{busy ? "저장 중" : submitLabel}</button>
      {picking && (
        <StationPicker title="모임 장소의 역" catalog={catalog} day={date ? dayOf(date) : undefined} withNearby onClose={() => setPicking(false)}
          onPick={(s, minutes) => { setOrigin(s); if (minutes) setWalk(Math.min(60, minutes)); setPicking(false); setError(undefined); }} />
      )}
    </form>
  );
}
