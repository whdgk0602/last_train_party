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
export function latestDeparture(trains: TruthTrain[], origin: string, home: string, walk: Walk, through = new Set<string>()) {
  return towards(trains, home, walk, through)(origin);
}

/** 집까지의 정답을 한 번 구해 두고 출발역마다 꺼내 쓴다. */
export function towards(trains: TruthTrain[], home: string, walk: Walk, through = new Set<string>()) {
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
            // 성수지선(1000번대)은 순환 열차와 이어지지 않는다.
            if (i === 0 && !/^1\d{3}$/.test(t.no) && through.has(key) && !joint.has(key + dep)) { joint.set(key + dep, `${t.no}→${then}`); changed = true; }
          }
          if (i === 0 || ok) continue;
          const change = [...(best.get(station) ?? [])].find(([line, last]) => last * 60 >= arr * 60 + slack + walk(station, t.line, line));
          const stay = i === t.stops.length - 1 ? [0, 1, 2, 3].map((w) => joint.get(`${t.line}|${station}${arr + w}`)).find(Boolean) : undefined;
          ok = station === home || !!change || !!stay;
          if (ok) then = `${station} ${show(arr)}${station === home ? "" : change ? `, ${path.get(`${station}|${change[0]}`)}` : ` 계속 ${stay}`}`;
        }
      }
    }
    return (origin: string) => {
      const found = [...(best.get(origin) ?? [])].sort((a, b) => b[1] - a[1])[0];
      return { at: found?.[1], route: found && path.get(`${origin}|${found[0]}`)! };
    };
  };
  const sure = solve("sure"), maybe = solve("maybe");
  return Object.assign((origin: string) => ({ sure: sure(origin).at, maybe: maybe(origin).at }), { route: (origin: string) => sure(origin).route ?? "" });
}

/** 신분당선 공식 응답은 차량 하나의 하루 운행을 섞어 보낸다. 노선의 역 순서대로 가장 이른 다음 역을 이어 운행별로 나눈다. */
export function splitRuns(t: TruthTrain, order: string[]): TruthTrain[] {
  const place = (s: { station: string }) => order.indexOf(s.station);
  const left = [...t.stops].sort((a, b) => a.dep - b.dep || place(a) - place(b)), runs: TruthTrain[] = [];
  while (left.length) {
    const run = [left.shift()!];
    for (;;) {
      const last = run.at(-1)!, i = left.findIndex((s) => place(s) === place(last) + 1 && s.arr >= last.dep && s.arr - last.dep <= 15);
      if (i < 0) break;
      run.push(...left.splice(i, 1));
    }
    if (run.length > 1) runs.push({ ...t, stops: run });
  }
  return runs;
}

/**
 * 공식 응답의 [역, 도착, 출발]을 정차 목록으로 바꾼다. 00:00은 빈칸으로 오고, 급행은 통과역과 정차역이 따로 붙어 온다.
 * 역 이름의 괄호는 뗀다.
 */
export function cleanStops(rows: [name: string, arr: string, dep: string][]): TruthTrain["stops"] {
  const near = (i: number, step: 1 | -1) => { for (let k = i + step; k >= 0 && k < rows.length; k += step) { const m = minutes(rows[k][step > 0 ? 1 : 2]) ?? minutes(rows[k][step > 0 ? 2 : 1]); if (m !== undefined) return m; } };
  const list = rows.map(([name, a, d], i) => {
    let arr = minutes(a), dep = minutes(d);
    const first = i === 0, last = i === rows.length - 1;
    if (arr === undefined && dep === undefined) {
      const before = near(i, -1), after = near(i, 1);
      if ((before === undefined || (before >= 1430 && before < 1440)) && (after === undefined || (after > 1440 && after <= 1450)) && before !== after) arr = dep = 1440;
    } else if (dep === undefined && arr === 1439 && !last) dep = 1440;
    else if (arr === undefined && !first && (dep === 1440 || dep === 1441)) arr = 1440;
    return { station: name.replace(/\(.*\)$/, "").trim(), arr, dep };
  });
  return list.filter((s) => s.arr !== undefined || s.dep !== undefined)
    .sort((x, y) => (x.dep ?? x.arr)! - (y.dep ?? y.arr)! || (x.arr ?? x.dep)! - (y.arr ?? y.dep)!)
    .filter((s, i) => i === 0 || s.arr !== undefined)
    .map((s) => ({ station: s.station, arr: (s.arr ?? s.dep)!, dep: (s.dep ?? s.arr)! }))
    .map((s, i, all) => (i > 0 && s.arr < all[i - 1].dep ? { ...s, arr: s.dep } : s));
}
