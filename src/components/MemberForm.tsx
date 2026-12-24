"use client";
import { useState } from "react";
import type { Station } from "../core/stations/catalog.ts";
import type { MyView, RoomInfo } from "../server/rooms.ts";
import { BufferField, Choices, dayOf, StationField, TextField, TimeField, type FormError } from "./fields.tsx";
import { StationPicker } from "./StationPicker.tsx";

export function MemberForm({ catalog, room, initial, submitLabel, onSubmit }: { catalog: Station[]; room: RoomInfo; initial?: MyView; submitLabel: string; onSubmit(body: object): Promise<void> }) {
  const [nickname, setNickname] = useState(initial?.nickname ?? "");
  const [home, setHome] = useState(() => catalog.find((s) => s.id === initial?.home));
  const [typing, setTyping] = useState(initial?.manual !== undefined); // 나갈 시각을 직접 입력하는지
  const [manual, setManual] = useState(initial?.manual ?? "");
  const [buffer, setBuffer] = useState(initial?.buffer ?? 10);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormError>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!nickname.trim()) return setError({ at: "nickname", text: "별명을 입력해 주세요." });
    if (typing && !manual) return setError({ at: "manual", text: "나갈 시각을 입력해 주세요." });
    if (!typing && !home) return setError({ at: "home", text: "집 근처 역을 골라주세요." });
    setBusy(true);
    try { await onSubmit({ nickname, buffer, ...(typing ? { manual } : { home: home!.id }) }); } catch (err) { setError({ text: (err as Error).message }); setBusy(false); }
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <fieldset className="field"><legend className="hidden">참여 방법</legend>
        <Choices name="how" value={typing ? "time" : "home"} options={[["home", "집 근처 역"], ["time", "나갈 시각 직접 입력"]]} onChange={(v) => { setTyping(v === "time"); setError(undefined); }} />
      </fieldset>
      <div className="pair wide">
        {typing
          ? <TimeField id="manual" label="나갈 시각" value={manual} hint="버스나 택시를 탈 때, 역이 지원되지 않을 때 써요." error={error} onChange={setManual} />
          : <StationField id="home" label="집 근처 역" station={home} error={error} onPick={() => setPicking(true)} />}
        <TextField id="nickname" label="별명" value={nickname} max={12} placeholder="모임에서 부르는 이름" error={error} onChange={setNickname} />
      </div>
      {!typing && <BufferField buffer={buffer} onChange={setBuffer} />}
      {!typing && <p className="note">집 근처 역은 다른 사람에게 보이지 않아요. 다만 나갈 시각으로 역이 추정될 수 있어요.</p>}
      {error && !error.at && <p className="error" role="alert">{error.text}</p>}
      <button type="submit" className="go" disabled={busy}>{busy ? "저장 중" : submitLabel}</button>
      {picking && (
        <StationPicker title="집 근처 역" catalog={catalog} day={dayOf(room.date)} onClose={() => setPicking(false)}
          onManual={() => { setPicking(false); setTyping(true); setError(undefined); }} onPick={(s) => { setHome(s); setPicking(false); setError(undefined); }} />
      )}
    </form>
  );
}
