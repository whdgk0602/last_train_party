import type { Station } from "./catalog.ts";

export interface Nearby { station: Station; meters: number; walkMinutes: number }

const rad = (deg: number) => (deg * Math.PI) / 180;
/** 길은 직선보다 길다고 보고 1.3배, 보행 속도는 환승 자료와 같은 초속 1.2m로 추정한다. */
const walkMinutes = (meters: number) => Math.max(1, Math.ceil((meters * 1.3) / 1.2 / 60));

export function nearestStations(catalog: Station[], here: { lat: number; lng: number }, limit = 3): Nearby[] {
  return catalog
    .flatMap((station) => {
      if (station.lat === undefined || station.lng === undefined) return [];
      const a = Math.sin(rad(station.lat - here.lat) / 2) ** 2 + Math.cos(rad(here.lat)) * Math.cos(rad(station.lat)) * Math.sin(rad(station.lng - here.lng) / 2) ** 2;
      const meters = 2 * 6_371_000 * Math.asin(Math.sqrt(a));
      return [{ station, meters, walkMinutes: walkMinutes(meters) }];
    })
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit);
}
