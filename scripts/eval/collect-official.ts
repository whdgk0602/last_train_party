// 평가용: 공식 역 페이지에 나온 밤 열차의 정차 시각을 하나씩 받는다. 변경금지 자료라 평가에만 쓰고 저장소에 넣지 않는다.
// 실행: node scripts/eval/collect-official.ts <페이지 폴더> <출력 파일> [더 받을 역 코드]...
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const [dir, out, ...extra] = process.argv.slice(2);
if (!dir || !out) throw new Error("페이지 폴더와 출력 파일이 필요합니다");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function get(path: string, form?: Record<string, string>): Promise<string> {
  for (let n = 1; ; n++) {
    try {
      const res = await fetch(`http://www.seoulmetro.co.kr/kr/${path}`, { signal: AbortSignal.timeout(90_000), ...(form && { method: "POST", body: new URLSearchParams(form) }) });
      if (!res.ok) throw new Error(String(res.status));
      return await res.text();
    } catch (e) { if (n === 4) throw e; console.warn("다시 시도", path, form?.trainNo ?? "", String(e)); await sleep(3000 * n); }
  }
}
/** 동시에 둘만, 사이를 두고 받는다. */
async function each<T>(list: T[], work: (x: T) => Promise<void>) {
  const queue = [...list];
  await Promise.all([0, 1].map(async () => { for (let x = queue.shift(); x !== undefined; x = queue.shift()) { await work(x); await sleep(150); } }));
}
await each(extra.filter((id) => !existsSync(`${dir}/st${id}.html`)), async (id) => writeFileSync(`${dir}/st${id}.html`, await get(`getStationInfo.do?action=time&stationId=${id}`)));

export interface OfficialTrain { line: string; week: string; no: string; stops: [name: string, arr: string, dep: string][] }
const wanted = new Map<string, Record<string, string>>();
for (const f of readdirSync(dir).filter((x) => /^st\d{4}\.html$/.test(x))) {
  const text = readFileSync(`${dir}/${f}`, "utf8");
  for (const m of text.matchAll(/title="[^"]*" time="(\d+)" week="(\d)" train-no="([^"]+)" line="([^"]*)" inouttag="(\d)"/g)) {
    const hour = Number(m[1]) % 24;
    if (hour < 3 || hour >= 21) wanted.set([m[4], m[2], m[3], m[5]].join("|"), { stationId: f.slice(2, 6), trainNo: m[3], line: m[4], inOutTag: m[5], weekTag: m[2] });
  }
}
const got: Record<string, OfficialTrain> = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const todo = [...wanted].filter(([k]) => !got[k]);
console.log("받을 열차", todo.length, "/", wanted.size);
let done = 0;
await each(todo, async ([key, form]) => {
  const html = await get("getTrainInfo.do", form);
  const stops = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => c[1].replace(/<[^>]*>/g, "").trim())).filter((c) => c.length >= 3 && c[0] !== "역명");
  got[key] = { line: form.line, week: form.weekTag, no: form.trainNo, stops: stops.map((c) => [c[0], c[1], c[2]]) };
  if (++done % 200 === 0) { writeFileSync(out, JSON.stringify(got)); console.log(done); }
});
writeFileSync(out, JSON.stringify(got));
console.log("끝", Object.keys(got).length, "정차 없음", Object.values(got).filter((t) => t.stops.length < 2).length);
