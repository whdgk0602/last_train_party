"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { roomTitle, shareText } from "../core/gathering/gathering.ts";
import { serviceSecondsAt } from "../core/departure/departure.ts";
import { clock, dateLabel } from "../core/service-day/format.ts";
import type { Station } from "../core/stations/catalog.ts";
import type { Role, RoomView } from "../server/rooms.ts";
import { api, ApiError, copy } from "./api.ts";
import { Board } from "./Board.tsx";
import { Details, Notes, REASON } from "./Details.tsx";
import { MemberForm } from "./MemberForm.tsx";
import { RoomForm } from "./RoomForm.tsx";

const POLL_MS = 10_000;

export function Room({ token, catalog }: { token: string; catalog: Station[] }) {
  const base = `/api/rooms/${token}`;
  const [view, setView] = useState<RoomView>();
  const [gone, setGone] = useState("");
  const [offline, setOffline] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<Role>();
  const [recovery, setRecovery] = useState<Partial<Record<Role, string>>>({});
  const [now, setNow] = useState(0);
  const offset = useRef(0); // 휴대폰 시계가 틀려도 서버 시각을 따른다
  const latest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const v = await api<RoomView>(base);
      if (turn !== latest.current) return; // 늦게 온 옛 응답은 버린다
      offset.current = Date.parse(v.now) - Date.now();
      setNow(Date.now() + offset.current); setView(v); setOffline("");
    } catch (e) {
      if (turn !== latest.current) return;
      if ((e as ApiError).code === "not_found") setGone((e as Error).message); else setOffline((e as Error).message);
    }
  }, [base]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => { clearInterval(timer); timer = undefined; if (document.hidden) return; void load(); timer = setInterval(() => { setNow(Date.now() + offset.current); void load(); }, POLL_MS); };
    const match = /^#(host|member)=([\w-]+)$/.exec(location.hash);
    if (match) {
      history.replaceState(null, "", location.pathname); // 토큰을 주소창에서 바로 지운다
      api(`${base}/recovery`, "PUT", { role: match[1], secret: match[2] }).then(() => setMessage("내 정보를 불러왔어요."), (e) => setMessage(e.code === "forbidden" ? "더 이상 쓸 수 없는 링크예요. 새로 만든 링크가 있는지 확인해 주세요." : e.message)).finally(start);
    } else start();
    document.addEventListener("visibilitychange", start);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", start); };
  }, [base, load]);

  /** 저장하고 바로 새로 읽는다. */
  async function run(work: () => Promise<unknown>) {
    setMessage("");
    try { await work(); await load(); } catch (e) { setMessage((e as Error).message); }
  }
  const share = async (text: string, done: string) => setMessage((await copy(text)) ? done : "복사하지 못했어요. 주소창의 주소를 직접 복사해 주세요.");

  if (gone) return <main><h1 className="ask">{gone}</h1><p className="lead">모임은 끝나고 하루 뒤에 지워져요.</p><Link className="go link" href="/">새 모임 만들기</Link></main>;
  if (!view) return <main><p className="lead" role="status">{offline || "모임을 불러오고 있어요"}</p>{offline && <button type="button" className="second" onClick={() => void load()}>다시 시도</button>}</main>;

  const { room, me, members, isHost } = view;
  const title = roomTitle(room.title, room.date), mine = members.find((m) => m.mine);
  const board = <Board members={members} nowSec={serviceSecondsAt(new Date(now), room.date)} />;

  if (editing === "host") return <main><h1 className="ask">모임 정보 바꾸기</h1><RoomForm catalog={catalog} initial={room} submitLabel="저장" onSubmit={async (b) => { await api(base, "PATCH", b); await load(); setEditing(undefined); }} /><button type="button" className="text" onClick={() => setEditing(undefined)}>취소</button></main>;
  if (editing === "member" && me) return <main><h1 className="ask">내 정보 바꾸기</h1><MemberForm catalog={catalog} room={room} initial={me} submitLabel="저장" onSubmit={async (b) => { await api(`${base}/me`, "PATCH", b); await load(); setEditing(undefined); }} /><button type="button" className="text" onClick={() => setEditing(undefined)}>취소</button></main>;

  return (
    <main className="room">
      <header><h1>{title}</h1><p>{dateLabel(room.date)} 밤, {room.origin}{room.origin.endsWith("역") ? "" : "역"}에서</p></header>
      {offline && <p className="warn" role="alert">{offline} 마지막으로 불러온 내용을 보여주고 있어요.</p>}
      <p className="toast" role="status">{message}</p>

      {!me && (
        <section className="join"><h2>몇 시에 나가야 하는지 알아볼까요?</h2>
          <MemberForm catalog={catalog} room={room} submitLabel="참여하기" onSubmit={async (b) => { const r = await api<{ recovery: string }>(`${base}/members`, "POST", b); setRecovery((v) => ({ ...v, member: r.recovery })); await load(); window.scrollTo(0, 0); }} />
        </section>
      )}
      {board}
      <div className="actions">
        <button type="button" className="second" onClick={() => share(location.origin + location.pathname, "모임 링크를 복사했어요. 톡방에 붙여 넣어 주세요.")}>모임 링크 복사</button>
        {members.length > 0 && <button type="button" className="second" onClick={() => share(shareText(title, members), "결과를 복사했어요. 톡방에 붙여 넣어 주세요.")}>결과 복사</button>}
      </div>

      {me && mine && (
        <section className="mine">
          <h2>{mine.leaveAtSec !== undefined ? `나는 ${clock(mine.leaveAtSec)}에 나가요` : "내 나갈 시각을 계산하지 못했어요"}</h2>
          {me.plan?.status === "unavailable" && <p>{REASON[me.plan.reason]}{me.plan.reason !== "same_station" && " 내 정보 바꾸기에서 나갈 시각을 직접 입력할 수 있어요."}</p>}
          <button type="button" className={me.departed ? "second wide" : "go"} aria-pressed={me.departed} onClick={() => run(() => api(`${base}/me/departed`, "PUT", { departed: !me.departed }))}>{me.departed ? "출발 취소" : "출발했어요"}</button>
          <Details plan={me.plan} walk={room.walk} buffer={me.buffer} />
          <div className="actions">
            {mine.leaveAtSec !== undefined && <button type="button" className="second" onClick={() => run(async () => { location.assign((await api<{ url: string }>(`${base}/calendar`, "POST")).url); })}>캘린더에 추가</button>}
            <button type="button" className="second" onClick={() => setEditing("member")}>내 정보 바꾸기</button>
          </div>
          <Recovery role="member" base={base} secret={recovery.member} onIssued={(s) => setRecovery((v) => ({ ...v, member: s }))} onCopy={share} />
          <Danger label="모임에서 나가기" confirm="내 정보를 지우고 나갈까요?" onConfirm={() => run(async () => { await api(`${base}/me`, "DELETE"); setRecovery((v) => ({ ...v, member: undefined })); })} />
        </section>
      )}
      {isHost && (
        <section className="mine">
          <h2>모임 관리</h2>
          <button type="button" className="second wide" onClick={() => setEditing("host")}>모임 정보 바꾸기</button>
          <Recovery role="host" base={base} secret={recovery.host} onIssued={(s) => setRecovery((v) => ({ ...v, host: s }))} onCopy={share} />
          <Danger label="모임 지우기" confirm="모두의 정보가 지워지고 되돌릴 수 없어요. 지울까요?" onConfirm={() => run(() => api(base, "DELETE"))} />
        </section>
      )}
      <Notes dataDate={view.dataDate} plan={me?.plan} />
    </main>
  );
}

function Recovery({ role, base, secret, onIssued, onCopy }: { role: Role; base: string; secret?: string; onIssued(secret: string): void; onCopy(text: string, done: string): void }) {
  const [error, setError] = useState("");
  const what = role === "host" ? "방장 링크" : "내 링크";
  const link = secret && `${location.origin}${location.pathname}#${role}=${secret}`;
  return (
    <div className="recovery">
      <b>다른 브라우저에서도 이어서 쓰려면</b>
      {link ? (
        <>
          <p>나만 쓰는 링크예요. 톡방에 올리지 마세요.</p>
          <button type="button" className="second" onClick={() => onCopy(link, `${what}를 복사했어요. 나만 볼 수 있는 곳에 보관하세요.`)}>{what} 복사</button>
          {/KAKAOTALK/i.test(navigator.userAgent) && <a className="second link" href={`kakaotalk://web/openExternal?url=${encodeURIComponent(link)}`}>다른 브라우저로 열기</a>}
        </>
      ) : (
        <>
          <p>새 링크를 만들면 전에 만든 {what}와 다른 기기의 연결은 끊겨요.</p>
          <button type="button" className="second" onClick={() => api<{ recovery: string }>(`${base}/recovery`, "POST", { role }).then((r) => onIssued(r.recovery), (e) => setError(e.message))}>{what} 만들기</button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function Danger({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm(): void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="text" onClick={() => setAsking(true)}>{label}</button>;
  return <div className="danger" role="group" aria-label={label}><p>{confirm}</p><button type="button" className="second" onClick={onConfirm}>{label}</button><button type="button" className="text" onClick={() => setAsking(false)}>취소</button></div>;
}
