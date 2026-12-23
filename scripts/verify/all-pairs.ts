// 모든 출발역·도착역 쌍 × 시간표 2개를 계산하고 독립 검사기로 확인한다. 문제가 한 건이라도 있으면 실패한다.
// 실행: node scripts/verify/all-pairs.ts
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { createPlanner } from "../../src/core/routing/last-train.ts";
import { readDataset } from "../../src/core/timetable/store.ts";
import { createChecker } from "./checker.ts";

const DATES = { weekday: "2026-12-23", weekend: "2026-12-26" } as const;
type Day = keyof typeof DATES;
interface Result { day: Day; counts: Record<string, number>; bad: string[]; ms: number[]; pairs: number }
const data = readDataset();
const stations = [...new Set(data.stops.map((s) => s.station))].sort();

if (isMainThread) {
  const started = Date.now();
  const next = (["weekday", "weekend"] as Day[]).flatMap((day) => stations.map((origin) => ({ day, origin })));
  const total = next.length;
  const results: Result[] = [];
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url));
    const give = () => w.postMessage(next.shift() ?? null);
    w.on("message", (r: Result | "ready") => { if (r !== "ready") results.push(r); give(); });
    w.on("error", reject);
    w.on("exit", (code) => (code ? reject(new Error(`작업자 종료 ${code}`)) : resolve()));
  })));
  if (results.length !== total) throw new Error(`결과 누락: ${results.length}/${total}`);
  for (const day of ["weekday", "weekend"] as Day[]) {
    const rs = results.filter((r) => r.day === day), counts: Record<string, number> = {};
    for (const r of rs) for (const [k, v] of Object.entries(r.counts)) counts[k] = (counts[k] ?? 0) + v;
    const ms = Float64Array.from(rs.flatMap((r) => r.ms)).sort();
    console.log(day, { 쌍: rs.reduce((n, r) => n + r.pairs, 0), ...counts, "p50(ms)": +ms[ms.length >> 1].toFixed(2), "p95(ms)": +ms[Math.floor(ms.length * 0.95)].toFixed(2) });
  }
  const bad = results.flatMap((r) => r.bad);
  console.log(`시간표 ${data.version}, 역 ${stations.length}곳, 문제 ${bad.length}건, ${((Date.now() - started) / 1000).toFixed(0)}초`);
  if (bad.length) { console.error(bad.slice(0, 20).join("\n")); process.exit(1); }
} else {
  const plan = createPlanner(data);
  const checkers = new Map<Day, ReturnType<typeof createChecker>>();
  parentPort!.on("message", (job: { day: Day; origin: string } | null) => {
    if (!job) return parentPort!.close();
    const { day, origin } = job;
    if (!checkers.has(day)) checkers.set(day, createChecker(data, day));
    const check = checkers.get(day)!;
    const out: Result = { day, counts: {}, bad: [], ms: [], pairs: 0 };
    const count = (k: string) => { out.counts[k] = (out.counts[k] ?? 0) + 1; };
    for (const home of stations) {
      if (home === origin) continue;
      out.pairs++;
      const t = performance.now(), r = plan(origin, home, DATES[day]);
      out.ms.push(performance.now() - t);
      count(r.status === "ok" ? "계산됨" : r.reason);
      if (r.status === "ok") {
        count(`환승 ${Math.min(r.journey.transfers.length, 5)}회${r.journey.transfers.length >= 5 ? " 이상" : ""}`);
        if (r.journey.transfers.some((x) => x.estimated)) count("추정 환승 포함");
        if (!r.earlierJourney) count("이른 경로 없음");
      }
      for (const b of check(origin, home, r)) out.bad.push(`${day} ${origin}→${home}: ${b}`);
    }
    parentPort!.postMessage(out);
  });
  parentPort!.postMessage("ready");
}
