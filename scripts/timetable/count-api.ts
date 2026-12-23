// M0 조사용. 조건 조합별 totalCount와 실제 반환 건수만 출력한다. 인자: "호선|상하행|주말구분|임시|건수|searchDt"
const key = process.env.DATA_GO_KR_SERVICE_KEY!.trim();
await Promise.all(process.argv.slice(2).map(async (a, i) => {
  await new Promise((r) => setTimeout(r, i * 250));
  const [lineNm, upbdnbSe, wkndSe, tmprTmtblYn, numOfRows, searchDt] = a.split("|");
  const p = new URLSearchParams({ serviceKey: key, dataType: "JSON", pageNo: "1", lineNm, upbdnbSe, wkndSe, tmprTmtblYn, numOfRows });
  if (searchDt) p.set("searchDt", searchDt);
  const t0 = Date.now();
  try {
    const res = await fetch(`https://apis.data.go.kr/B553766/schedule/getTrainSch?${p}`, { signal: AbortSignal.timeout(60_000) });
    const text = await res.text();
    let j: any; try { j = JSON.parse(text).response; } catch { return console.log(a, res.status, text.slice(0, 200).replaceAll(key, "<key>")); }
    const item = j?.body?.items?.item ?? [];
    const list = Array.isArray(item) ? item : [item];
    const vld: Record<string, number> = {};
    for (const x of list) { const k = `${x.wkndSe} ${x.vldBgngDt}~${x.vldEndDt}`; vld[k] = (vld[k] ?? 0) + 1; }
    console.log(a, j?.header?.resultCode, "total", j?.body?.totalCount, "got", list.length, `${Date.now() - t0}ms`, vld);
  } catch (e) { console.log(a, String(e).replaceAll(key, "<key>")); }
}));
