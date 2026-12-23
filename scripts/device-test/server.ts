// M0 조사용으로 쓰고 버리는 카카오톡 브라우저 확인 페이지. 서비스 코드가 아니다.
// 실행: node scripts/device-test/server.ts  (기본 포트 4000)
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

const PORT = Number(process.env.PORT ?? 4000);

// 내일 00:20(한국 시각) 일정. 5분 전 알림을 넣어 자정 표기까지 함께 확인한다.
function ics() {
  const kst = new Date(Date.now() + 9 * 3600_000);
  const start = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + 1, 0, 20) - 9 * 3600_000);
  const f = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//device-test//KO", "BEGIN:VEVENT",
    `UID:${randomBytes(8).toString("hex")}@device-test`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`,
    `DTEND:${f(new Date(+start + 600_000))}`, "SUMMARY:나갈 시각 테스트 00:20", "BEGIN:VALARM", "ACTION:DISPLAY",
    "DESCRIPTION:나갈 시각", "TRIGGER:-PT5M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

const page = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex"><title>브라우저 확인</title><style>
body{font:16px/1.5 sans-serif;margin:20px;max-width:560px}a,button{display:block;width:100%;box-sizing:border-box;padding:12px;margin:8px 0;
font:inherit;text-align:center;background:#eee;color:#111;border:1px solid #999;border-radius:8px;text-decoration:none}
pre{white-space:pre-wrap;word-break:break-all;background:#f6f6f6;padding:10px}h2{font-size:17px;margin-top:28px}textarea{width:100%;height:70px;box-sizing:border-box;font:inherit}
</style></head><body><h1>브라우저 확인</h1><p>시험용 페이지입니다. 개인정보를 넣지 마세요.</p><pre id="info">확인 중</pre>
<h2>A. 쿠키</h2><p>위 "쿠키 ID"를 기억하고, 페이지를 닫은 뒤 다시 열어 같은지 보세요.</p>
<h2>B. 캘린더</h2><a href="/test.ics">B1. 서버 파일 열기</a><a href="/test.ics?download=1">B2. 서버 파일 내려받기</a><button id="blob">B3. 브라우저에서 만든 파일</button>
<h2>C. 복사</h2><button id="c1">C1. Clipboard API</button><button id="c2">C2. 예전 방식</button><textarea aria-label="붙여넣기 확인" placeholder="여기에 붙여 넣어 확인"></textarea>
<h2>D. 외부 브라우저</h2><a id="d1">D1. 카카오톡 외부 열기</a><a id="d2">D2. Android Chrome 열기</a>
<p>열린 뒤 "쿠키 ID"가 달라졌는지 보세요. D1은 복구 토큰을 함께 넘깁니다.</p>
<h2>E. 복구 링크</h2><button id="e1">E1. 복구 링크 복사</button><p>복사한 주소를 Safari나 Chrome에 붙여 넣고 "쿠키 ID"가 처음과 같은지 보세요.</p>
<h2>동작 기록</h2><pre id="log"></pre>
<script>
const $=i=>document.getElementById(i),log=t=>$("log").textContent+=t+"\\n";
const text="[시험] 첫 출발 23:18 민수\\n다음 23:31 지연";
const old=t=>{const a=document.createElement("textarea");a.value=t;document.body.append(a);a.select();a.setSelectionRange(0,t.length);const ok=document.execCommand("copy");a.remove();return ok};
const copy=async t=>{try{await navigator.clipboard.writeText(t);return "Clipboard API"}catch{return old(t)?"예전 방식":"실패"}};
(async()=>{
  const h=new URLSearchParams(location.hash.slice(1)).get("k");let rec="해당 없음";
  if(h){history.replaceState(null,"",location.pathname);const r=await fetch("/recover",{method:"POST",body:h});rec=r.ok?"성공":"실패"}
  const s=await(await fetch("/session",{cache:"no-store"})).json();
  $("info").textContent="쿠키 ID: "+s.id.slice(0,6)+"\\n쿠키 상태: "+(s.existing?"기존 쿠키 유지됨":"새로 만듦")+"\\n복구: "+rec+"\\nHTTPS: "+isSecureContext+"\\nUA: "+navigator.userAgent;
  const link=location.origin+"/#k="+s.id;
  $("d1").href="kakaotalk://web/openExternal?url="+encodeURIComponent(link);
  $("d2").href="intent://"+location.host+"/#Intent;scheme="+location.protocol.slice(0,-1)+";package=com.android.chrome;end";
  $("e1").onclick=async()=>log("E1 "+await copy(link));
})().catch(e=>$("info").textContent="오류: "+e.message);
$("c1").onclick=async()=>{try{await navigator.clipboard.writeText(text);log("C1 성공")}catch(e){log("C1 실패 "+e.name)}};
$("c2").onclick=()=>log("C2 "+(old(text)?"성공":"실패"));
$("blob").onclick=async()=>{const b=await(await fetch("/test.ics")).blob(),a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="test.ics";document.body.append(a);a.click();a.remove();log("B3 실행")};
</script></body></html>`;

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  const cookie = (id: string) => `device_test=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure}`;
  const send = (code: number, type: string, body: string, extra = {}) =>
    res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", ...extra }).end(body);

  if (url.pathname === "/" && req.method === "GET") return send(200, "text/html; charset=utf-8", page);
  if (url.pathname === "/test.ics") return send(200, "text/calendar; charset=utf-8", ics(),
    { "Content-Disposition": `${url.searchParams.has("download") ? "attachment" : "inline"}; filename="test.ics"` });
  if (url.pathname === "/session") {
    const old = /device_test=([0-9a-f]{32})/.exec(req.headers.cookie ?? "")?.[1];
    const id = old ?? randomBytes(16).toString("hex");
    return send(200, "application/json", JSON.stringify({ id, existing: !!old }), old ? {} : { "Set-Cookie": cookie(id) });
  }
  if (url.pathname === "/recover" && req.method === "POST") {
    let body = "";
    for await (const c of req) if ((body += c).length > 100) break;
    return /^[0-9a-f]{32}$/.test(body) ? send(200, "text/plain", "ok", { "Set-Cookie": cookie(body) }) : send(400, "text/plain", "bad");
  }
  send(404, "text/plain", "not found");
}).listen(PORT, "127.0.0.1", () => console.log(`http://localhost:${PORT}`));
