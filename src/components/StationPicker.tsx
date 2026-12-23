"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ServiceDay } from "../core/service-day/service-day.ts";
import type { Station } from "../core/stations/catalog.ts";
import { nearestStations, type Nearby } from "../core/stations/nearest.ts";
import { searchStations } from "../core/stations/search.ts";
import { Lines } from "./lines.tsx";

interface Props {
  title: string; catalog: Station[]; day?: ServiceDay; withNearby?: boolean;
  onPick(station: Station, walkMinutes?: number): void; onManual?(): void; onClose(): void;
}
type Locating = { state: "idle" | "asking" } | { state: "found"; list: Nearby[] } | { state: "failed"; message: string };

export function StationPicker({ title, catalog, day, withNearby, onPick, onManual, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [near, setNear] = useState<Locating>({ state: "idle" });
  useEffect(() => { dialog.current?.showModal(); }, []);
  const found = useMemo(() => searchStations(catalog, query), [catalog, query]);

  function locate() {
    if (!navigator.geolocation) return setNear({ state: "failed", message: "이 브라우저에서는 위치를 쓸 수 없어요. 역 이름으로 찾아주세요." });
    setNear({ state: "asking" });
    navigator.geolocation.getCurrentPosition(
      // 좌표는 여기서만 쓰고 저장하거나 보내지 않는다.
      ({ coords }) => {
        const list = nearestStations(catalog, { lat: coords.latitude, lng: coords.longitude }).filter((n) => n.meters < 5000);
        setNear(list.length ? { state: "found", list } : { state: "failed", message: "5km 안에서 역을 찾지 못했어요. 역 이름으로 찾아주세요." });
      },
      (e) => setNear({ state: "failed", message: e.code === e.PERMISSION_DENIED ? "위치 권한이 꺼져 있어요. 역 이름으로 찾아주세요." : "위치를 확인하지 못했어요. 역 이름으로 찾아주세요." }),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const row = (s: Station, extra?: Nearby) => {
    const none = !!s.unsupported || (!!day && s.missing[day].length === s.lines.length);
    const label = <><b>{s.names.join(" · ")}</b><Lines lines={s.lines} /></>;
    if (none) return (
      <li key={s.id} className="station off">
        <div>{label}<p>{s.unsupported ? "아직 지원하지 않는 노선이에요." : "이 날은 유효한 시간표가 없어요."}</p></div>
        {onManual && <button type="button" className="text" onClick={onManual}>시각 직접 입력</button>}
      </li>
    );
    return (
      <li key={s.id} className="station">
        <button type="button" onClick={() => onPick(s, extra?.walkMinutes)}>
          {label}{extra && <span className="far">걸어서 약 {extra.walkMinutes}분</span>}
        </button>
      </li>
    );
  };

  return (
    <dialog ref={dialog} className="picker" aria-label={title} onClose={onClose}>
      <header><h2>{title}</h2><button type="button" className="text" onClick={() => dialog.current?.close()}>닫기</button></header>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="역 이름" aria-label="역 이름" autoFocus autoComplete="off" enterKeyHint="search" />
      <div className="results">
        {query.trim() ? (
          found.length ? <ul>{found.map((s) => row(s))}</ul> : <p className="hint">찾는 역이 없어요. {onManual ? "이름을 확인하거나, 나갈 시각을 알고 있다면 직접 입력해 주세요." : "이름을 확인해 주세요."}</p>
        ) : withNearby && (
          <>
            <button type="button" className="second" onClick={locate} disabled={near.state === "asking"}>{near.state === "asking" ? "위치 확인 중" : "내 위치에서 가까운 역 찾기"}</button>
            {near.state === "found" && <><ul>{near.list.map((n) => row(n.station, n))}</ul><p className="hint">1~8호선 일부 역만 찾아요. 더 가까운 역이 있으면 이름으로 찾아주세요. 걷는 시간은 직선거리로 추정했어요.</p></>}
            {near.state === "failed" && <p className="hint" role="alert">{near.message}</p>}
            {near.state === "idle" && <p className="hint">위치는 이 기기에서만 쓰고 보내지 않아요.</p>}
          </>
        )}
      </div>
      {onManual && <button type="button" className="text manual" onClick={onManual}>나갈 시각을 직접 입력할게요</button>}
    </dialog>
  );
}
