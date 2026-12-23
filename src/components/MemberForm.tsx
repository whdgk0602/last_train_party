"use client";
import { useState } from "react";
import type { Station } from "../core/stations/catalog.ts";
import type { MyView, RoomInfo } from "../server/rooms.ts";
import { BufferField, dayOf, ManualSign, Sign, TextField } from "./fields.tsx";
import { StationPicker } from "./StationPicker.tsx";

export function MemberForm({ catalog, room, initial, submitLabel, onSubmit }: { catalog: Station[]; room: RoomInfo; initial?: MyView; submitLabel: string; onSubmit(body: object): Promise<void> }) {
  const [nickname, setNickname] = useState(initial?.nickname ?? "");
  const [home, setHome] = useState(() => catalog.find((s) => s.id === initial?.home));
  const [manual, setManual] = useState(initial?.manual); // undefined면 역으로 계산한다
  const [buffer, setBuffer] = useState(initial?.buffer ?? 10);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!nickname.trim()) return setError("별명을 입력해 주세요.");
    if (manual === "") return setError("나갈 시각을 입력해 주세요.");
    if (manual === undefined && !home) return setError("집 근처 역을 골라주세요.");
    setBusy(true);
    try { await onSubmit({ nickname, buffer, ...(manual === undefined ? { home: home!.id } : { manual }) }); } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      {manual === undefined
        ? <Sign sides={[{ label: "모임 장소", station: catalog.find((s) => s.id === room.origin) }, { label: "집 근처", station: home, onPick: () => setPicking(true) }]} />
        : <ManualSign value={manual} onChange={setManual} onBack={() => setManual(undefined)} />}
      <TextField id="nickname" label="별명" value={nickname} max={12} onChange={setNickname} />
      {manual === undefined && <BufferField buffer={buffer} onChange={setBuffer} />}
      <p className="hint">집 근처 역은 다른 사람에게 보이지 않아요. 다만 나갈 시각으로 역이 추정될 수 있어요.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="go" disabled={busy}>{busy ? "저장 중" : submitLabel}</button>
      {picking && (
        <StationPicker title="집 근처 역" catalog={catalog} day={dayOf(room.date)} onClose={() => setPicking(false)}
          onManual={() => { setPicking(false); setManual((m) => m ?? ""); }} onPick={(s) => { setHome(s); setPicking(false); setError(""); }} />
      )}
    </form>
  );
}
