"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ServiceDay } from "../core/service-day/service-day.ts";
import type { Station } from "../core/stations/catalog.ts";
import { nearestStations, type Nearby } from "../core/stations/nearest.ts";
import { searchStations } from "../core/stations/search.ts";
import { Lines } from "./lines.tsx";

interface Props {
  title: string; catalog: Station[]; day?: ServiceDay; withNearby?: boolean; manualLink?: boolean;
  onPick(station: Station, walkMinutes?: number): void; onManual?(): void; onClose(): void;
}
type Locating = { state: "idle" | "asking" } | { state: "found"; list: Nearby[] } | { state: "failed"; title: string; text: string };

export function StationPicker({ title, catalog, day, withNearby, manualLink, onPick, onManual, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [near, setNear] = useState<Locating>({ state: "idle" });
  useEffect(() => { dialog.current?.showModal(); }, []);
  const found = useMemo(() => searchStations(catalog, query), [catalog, query]);

  function locate() {
    if (!navigator.geolocation) return setNear({ state: "failed", title: "위치를 확인할 수 없어요", text: "이 브라우저에서는 위치를 쓸 수 없어요. 역 이름으로 찾아주세요." });
    setNear({ state: "asking" });
    navigator.geolocation.getCurrentPosition(
      // 좌표는 여기서만 쓰고 저장하거나 보내지 않는다.
      ({ coords }) => {
        const list = nearestStations(catalog, { lat: coords.latitude, lng: coords.longitude }).filter((n) => n.meters < 5000);
        setNear(list.length ? { state: "found", list } : { state: "failed", title: "가까운 역이 없어요", text: "5km 안에서 역을 찾지 못했어요. 역 이름으로 찾아주세요." });
      },
      (e) => setNear({ state: "failed", title: "위치를 확인할 수 없어요", text: e.code === e.PERMISSION_DENIED ? "브라우저 설정에서 위치 권한을 켜거나, 역 이름으로 찾아주세요." : "잠시 뒤 다시 누르거나, 역 이름으로 찾아주세요." }),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const reason = (s: Station) => (s.unsupported ? "아직 시간표가 없는 노선이라 막차를 계산할 수 없어요." : day && s.missing[day].length === s.lines.length ? "이 날은 유효한 시간표가 없어요." : undefined);
  const row = (s: Station, extra?: Nearby) => {
    const off = reason(s);
    const label = <><b>{s.names.join(" · ")}</b><Lines lines={s.lines} /></>;
    return (
      <li key={s.id}>
        {off
          ? <div className="station off">{label}<p>{off}</p></div>
          : <button type="button" className="station" onClick={() => onPick(s, extra?.walkMinutes)}>{label}{extra && <span className="far">걸어서 약 {extra.walkMinutes}분</span>}</button>}
      </li>
    );
  };

  return (
    <dialog ref={dialog} className="picker" aria-label={title} onClose={onClose}>
      <header><h2>{title}</h2><button type="button" className="close" onClick={() => dialog.current?.close()}>닫기</button></header>
      <div className="search">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4 4" /></svg>
        <input className="box" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="역 이름" aria-label="역 이름" autoFocus autoComplete="off" enterKeyHint="search" />
      </div>
      <div className="results">
        {query.trim() ? (
          <>
            {found.length ? <ul>{found.map((s) => row(s))}</ul> : <Message title="찾는 역이 없어요" text="역 이름을 다시 확인해 주세요." />}
            {onManual && (!found.length || found.some(reason)) && <div className="instead"><p>나갈 시각을 알고 있다면 직접 입력해 주세요.</p><button type="button" className="second" onClick={onManual}>시각 직접 입력</button></div>}
          </>
        ) : withNearby && (
          <>
            <button type="button" className="second" onClick={locate} disabled={near.state === "asking"}>내 위치에서 가까운 역 찾기</button>
            <p className="note">위치는 이 기기에서만 쓰고 보내지 않아요.</p>
            {near.state === "asking" && <Message title="내 위치를 확인하고 있어요" text="잠시만 기다려 주세요." />}
            {near.state === "found" && <><ul>{near.list.map((n) => row(n.station, n))}</ul><p className="note">1~8호선 일부 역만 찾아요. 더 가까운 역이 있으면 이름으로 찾아주세요. 걷는 시간은 직선거리로 추정했어요.</p></>}
            {near.state === "failed" && <Message title={near.title} text={near.text} alert />}
          </>
        )}
      </div>
      {onManual && manualLink && !query.trim() && <button type="button" className="text" onClick={onManual}>나갈 시각을 직접 입력할게요</button>}
    </dialog>
  );
}

const Message = ({ title, text, alert }: { title: string; text: string; alert?: boolean }) => <div className="message" role={alert ? "alert" : "status"}><b>{title}</b><p>{text}</p></div>;
