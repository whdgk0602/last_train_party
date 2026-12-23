import type { Station } from "./catalog.ts";

const ALIASES: Record<string, string> = { ddp: "동대문역사문화공원", 동역사: "동대문역사문화공원", 고터: "고속터미널", 가디단: "가산디지털단지", 구디단: "구로디지털단지", 디엠시: "디지털미디어시티", dmc: "디지털미디어시티", 서구청: "서해구청" };

export function searchStations(catalog: Station[], input: string, limit = 20): Station[] {
  const typed = input.replace(/\s/g, "").toLowerCase();
  if (!typed) return [];
  const q = ALIASES[typed] ?? ALIASES[typed.replace(/역$/, "")] ?? typed;
  const found = match(catalog, q);
  // "창동역"처럼 붙여 쓴 '역'은 그대로 찾아서 없을 때만 뗀다.
  return (found.length ? found : match(catalog, q.replace(/(.)역$/, "$1"))).slice(0, limit);
}

function match(catalog: Station[], q: string): Station[] {
  const rank = (name: string) => (name === q || name === `${q}역` ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3);
  return catalog
    .map((s) => ({ s, rank: Math.min(...s.names.map(rank)) }))
    .filter((x) => x.rank < 3)
    .sort((a, b) => a.rank - b.rank || Number(!!a.s.unsupported) - Number(!!b.s.unsupported) || a.s.id.length - b.s.id.length || a.s.id.localeCompare(b.s.id, "ko"))
    .map((x) => x.s);
}
