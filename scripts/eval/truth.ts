// 공식 시각만으로 가장 늦은 출발을 구한다. 서비스의 탐색 코드와 시간표를 쓰지 않는다.
/** 시각은 운행일 00:00 기준 분이다. 공식 자료는 초를 버린 값이라 실제는 그 분의 0~59초다. */
export interface TruthTrain { line: string; no: string; stops: { station: string; arr: number; dep: number }[] }
export type Walk = (station: string, from: string, to: string) => number;

export function minutes(t: string): number | undefined {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return undefined;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v < 240 ? v + 1440 : v;
}

/** through: 종착해도 같은 열차가 이어 달리는 "노선|역" */
export function latestDeparture(trains: TruthTrain[], origin: string, home: string, walk: Walk, through = new Set<string>(), explain?: (path: string) => void) {
  const solve = (kind: "sure" | "maybe") => {
    // 승강장마다 집에 갈 수 있는 가장 늦은 출발 시각을 더 늦출 수 없을 때까지 고친다.
    const best = new Map<string, Map<string, number>>(), joint = new Map<string, string>(), path = new Map<string, string>();
    const show = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const slack = kind === "sure" ? 59 : -59;
    for (let changed = true; changed; ) {
      changed = false;
      for (const t of trains) {
        let ok = false, then = "";
        for (let i = t.stops.length - 1; i >= 0; i--) {
          const { station, arr, dep } = t.stops[i];
          if (ok) {
            const at = best.get(station) ?? best.set(station, new Map()).get(station)!;
            if ((at.get(t.line) ?? -1) < dep) { at.set(t.line, dep); path.set(`${station}|${t.line}`, `${t.line} ${t.no} ${station} ${show(dep)}→${then}`); changed = true; }
            const key = `${t.line}|${station}`;
            if (i === 0 && through.has(key) && !joint.has(key + dep)) { joint.set(key + dep, `${t.no}→${then}`); changed = true; }
          }
          if (i === 0 || ok) continue;
          const change = [...(best.get(station) ?? [])].find(([line, last]) => last * 60 >= arr * 60 + slack + walk(station, t.line, line));
          const stay = i === t.stops.length - 1 ? [0, 1, 2, 3].map((w) => joint.get(`${t.line}|${station}${arr + w}`)).find(Boolean) : undefined;
          ok = station === home || !!change || !!stay;
          if (ok) then = `${station} ${show(arr)}${station === home ? "" : change ? `, ${path.get(`${station}|${change[0]}`)}` : ` 계속 ${stay}`}`;
        }
      }
    }
    const found = [...(best.get(origin) ?? [])].sort((a, b) => b[1] - a[1])[0];
    if (found && kind === "sure") explain?.(path.get(`${origin}|${found[0]}`)!);
    return found?.[1];
  };
  return { sure: solve("sure"), maybe: solve("maybe") };
}

/** 공식 응답은 번호가 같은 두 열차를 하나로 보내기도 한다. 시각이 거꾸로 가면 다른 열차로 본다. */
export function splitBackward(t: TruthTrain): TruthTrain[] {
  const parts: TruthTrain["stops"][] = [[]];
  for (const s of t.stops) {
    const last = parts.at(-1)!.at(-1);
    if (last && s.arr < last.dep) parts.push([]);
    parts.at(-1)!.push(s);
  }
  return parts.map((stops) => ({ ...t, stops }));
}
