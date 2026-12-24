"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { roomTitle, shareText } from "../core/gathering/gathering.ts";
import { serviceSecondsAt } from "../core/departure/departure.ts";
import { dateLabel } from "../core/service-day/format.ts";
import type { Station } from "../core/stations/catalog.ts";
import type { Role, RoomView } from "../server/rooms.ts";
import { api, ApiError, copy } from "./api.ts";
import { Benches, People } from "./Board.tsx";
import { Brand } from "./Brand.tsx";
import { Gathering, RoomHeader } from "./Gathering.tsx";
import { Edit } from "./Edit.tsx";
import { MemberForm } from "./MemberForm.tsx";
import { Loading, Notice } from "./Notice.tsx";
import { RoomForm } from "./RoomForm.tsx";
import { Sheet } from "./Sheet.tsx";
import { useToast } from "./Toast.tsx";

const POLL_MS = 10_000, NIGHT_END = 28 * 3600; // 다음 날 새벽 4시

export function Room({ token, catalog }: { token: string; catalog: Station[] }) {
  const base = `/api/rooms/${token}`;
  const [view, setView] = useState<RoomView>();
  const [gone, setGone] = useState<"missing" | "deleted">();
  const [offline, setOffline] = useState("");
  const { say, toast } = useToast();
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
      if ((e as ApiError).code === "not_found") setGone((v) => v ?? "missing"); else setOffline((e as Error).message);
    }
  }, [base]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => { clearInterval(timer); timer = undefined; if (document.hidden) return; void load(); timer = setInterval(() => { setNow(Date.now() + offset.current); void load(); }, POLL_MS); };
    const match = /^#(host|member)=([\w-]+)$/.exec(location.hash);
    if (match) {
      history.replaceState(null, "", location.pathname); // 토큰을 주소창에서 바로 지운다
      api(`${base}/recovery`, "PUT", { role: match[1], secret: match[2] }).then(() => say("내 정보를 불러왔어요."), (e) => say(e.code === "forbidden" ? "더 이상 쓸 수 없는 링크예요. 새로 만든 링크가 있는지 확인해 주세요." : e.message)).finally(start);
    } else start();
    document.addEventListener("visibilitychange", start);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", start); };
  }, [base, load, say]);

  /** 저장하고 바로 새로 읽는다. */
  async function run(work: () => Promise<unknown>) {
    try { await work(); await load(); } catch (e) { say((e as Error).message); }
  }
  const share = async (text: string, done: string) => say((await copy(text)) ? done : "복사하지 못했어요. 주소창의 주소를 직접 복사해 주세요.");

  const again = <Link className="go" href="/">모임 만들기</Link>;
  if (gone === "deleted") return <Notice title="모임을 지웠어요" text="참여한 사람들도 이제 볼 수 없어요. 새 모임을 만들 수 있어요.">{again}</Notice>;
  if (view && serviceSecondsAt(new Date(now), view.room.date) >= NIGHT_END) return <Notice title="끝난 모임이에요" text={`${dateLabel(view.room.date)} 밤 모임이었어요. 새 모임을 만들 수 있어요.`}>{again}</Notice>;
  if (gone) return <Notice title="모임을 찾을 수 없어요" text="지워졌거나 링크가 잘못됐어요. 보낸 사람에게 링크를 다시 받아 주세요.">{again}</Notice>;
  if (!view) return offline ? <Notice title="모임을 불러오지 못했어요" text={offline}><button type="button" className="go" onClick={() => { setOffline(""); void load(); }}>다시 불러오기</button></Notice> : <Loading />;

  const { room, me, members, isHost } = view;
  const title = roomTitle(room.title, room.date), mine = members.find((m) => m.mine);

  const stopEditing = () => setEditing(undefined);
  const save = async (url: string, body: object, close: () => void) => { await api(url, "PATCH", body); await load(); close(); };
  const link = () => share(location.origin + location.pathname, "모임 링크를 복사했어요. 톡방에 붙여 넣어 주세요.");
  const linkButton = (place: string) => <button type="button" className={`second compact ${place}`} onClick={link}>모임 링크 복사</button>;
  const offlineNote = offline && <div className="offline" role="status"><p><b>연결이 끊겼어요.</b> <span>{koreanClock(view.now)}에 불러온 내용이에요.</span></p><button type="button" className="text" onClick={() => void load()}>다시 불러오기</button></div>;
  const header = <RoomHeader title={title} date={room.date} origin={room.origin} joining={!me}>{me && linkButton("on-phone")}</RoomHeader>;
  const nowSec = serviceSecondsAt(new Date(now), room.date);
  const menu = (
    <Menu isHost={isHost} joined={!!me} canCalendar={mine?.leaveAtSec !== undefined} recovery={recovery} count={members.length}
      onCalendar={() => run(async () => { location.assign((await api<{ url: string }>(`${base}/calendar`, "POST")).url); })} onEdit={setEditing} onCopy={share}
      onIssue={(role) => run(async () => { const r = await api<{ recovery: string }>(`${base}/recovery`, "POST", { role }); setRecovery((v) => ({ ...v, [role]: r.recovery })); })}
      onLeave={() => run(async () => { await api(`${base}/me`, "DELETE"); setRecovery((v) => ({ ...v, member: undefined })); })} onDelete={() => run(async () => { await api(base, "DELETE"); setGone("deleted"); })} />
  );

  return (
    <>
      <Brand wide>{me && linkButton("")}</Brand>
      {offlineNote && <div className="strip on-pc">{offlineNote}</div>}
      <div className="handrail" aria-hidden />
      <main className="room">
        {me && mine ? (
          <Gathering header={header} notice={offlineNote && <div className="on-phone">{offlineNote}</div>} members={members} nowSec={nowSec} plan={me.plan} walk={room.walk} buffer={me.buffer} dataDate={view.dataDate}
            onDeparted={(departed) => run(() => api(`${base}/me/departed`, "PUT", { departed }))} onCopy={() => share(shareText(title, members), "결과를 복사했어요. 톡방에 붙여 넣어 주세요.")} />
        ) : (
          <div className="cols join">
            <div className="col">
              <div className="top">
                {header}{offlineNote && <div className="on-phone">{offlineNote}</div>}
                <h1 className="ask">집까지 가려면 <span>몇 시에 나가야 할까요?</span></h1>
                <MemberForm catalog={catalog} room={room} submitLabel="참여하기" onSubmit={async (b) => { const r = await api<{ recovery: string }>(`${base}/members`, "POST", b); setRecovery((v) => ({ ...v, member: r.recovery })); await load(); window.scrollTo(0, 0); }} />
              </div>
            </div>
            <div className="col">
              <Benches members={members} joining />
              <div className="list">
                {members.length ? <People members={members} nowSec={nowSec} /> : <p className="lead">아직 참여한 사람이 없어요. 먼저 참여한 뒤 모임 링크를 보내 주세요.</p>}
                <button type="button" className="second" onClick={link}>모임 링크 복사</button>
              </div>
            </div>
          </div>
        )}
        {(me || isHost) && menu}
      </main>
      {editing === "host" && <Edit title="모임 정보 바꾸기" onClose={stopEditing}>{(close) => <RoomForm catalog={catalog} initial={room} submitLabel="모임 정보 저장" onSubmit={(b) => save(base, b, close)} />}</Edit>}
      {editing === "member" && me && <Edit title="내 정보 바꾸기" onClose={stopEditing}>{(close) => <MemberForm catalog={catalog} room={room} initial={me} submitLabel="내 정보 저장" onSubmit={(b) => save(`${base}/me`, b, close)} />}</Edit>}
      {toast}
    </>
  );
}

/** 저장된 시각을 휴대폰 시간대와 상관없이 한국 시각으로 보여준다. */
const koreanClock = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(11, 16);

interface MenuProps {
  isHost: boolean; joined: boolean; canCalendar: boolean; count: number; recovery: Partial<Record<Role, string>>;
  onCalendar(): void; onEdit(role: Role): void; onCopy(text: string, done: string): void;
  onIssue(role: Role): Promise<void>; onLeave(): Promise<void>; onDelete(): Promise<void>;
}
type Asking = "leave" | "delete" | Role;
const LINK: Record<Role, string> = { member: "내 링크", host: "방장 링크" };

function Menu({ isHost, joined, canCalendar, count, recovery, onCalendar, onEdit, onCopy, onIssue, onLeave, onDelete }: MenuProps) {
  const [asking, setAsking] = useState<Asking>();
  const links = (role: Role) => {
    const what = LINK[role], secret = recovery[role];
    if (!secret) return <button type="button" onClick={() => setAsking(role)}>{what} 만들기</button>;
    const url = `${location.origin}${location.pathname}#${role}=${secret}`;
    return (
      <>
        <button type="button" onClick={() => onCopy(url, `${what}를 복사했어요. 나만 쓰는 링크라 톡방에 올리지 마세요.`)}>{what} 복사</button>
        {/KAKAOTALK/i.test(navigator.userAgent) && <a href={`kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`}>다른 브라우저로 열기</a>}
      </>
    );
  };
  const sheet = {
    leave: { title: "모임에서 나갈까요?", text: "내 정보가 지워지고 참여자 목록에서 빠져요.", action: "모임에서 나가기", danger: true, onConfirm: onLeave },
    delete: { title: "이 모임을 지울까요?", text: `${count > 0 ? `참여한 ${count}명 모두 이 모임을 볼 수 없게 돼요. ` : ""}지운 모임은 되돌릴 수 없어요.`, action: "모임 지우기", danger: true, onConfirm: onDelete },
    member: { title: "내 링크를 만들까요?", text: "다른 브라우저에서도 이어서 쓸 수 있는 링크예요. 새로 만들면 전에 만든 내 링크와 다른 기기의 연결은 끊겨요.", action: "내 링크 만들기", onConfirm: () => onIssue("member") },
    host: { title: "방장 링크를 만들까요?", text: "다른 브라우저에서도 모임을 관리할 수 있는 링크예요. 새로 만들면 전에 만든 방장 링크와 다른 기기의 연결은 끊겨요.", action: "방장 링크 만들기", onConfirm: () => onIssue("host") },
  };
  return (
    <div className="menu">
      {joined && (
        <section aria-label="내 메뉴">
          {canCalendar && <button type="button" onClick={onCalendar}>캘린더에 추가</button>}
          <button type="button" onClick={() => onEdit("member")}>내 정보 바꾸기</button>
          {links("member")}
          <button type="button" className="danger" onClick={() => setAsking("leave")}>모임에서 나가기</button>
        </section>
      )}
      {isHost && (
        <section aria-label="방장 메뉴">
          <p className="note">방장에게만 보여요</p>
          <button type="button" onClick={() => onEdit("host")}>모임 정보 바꾸기</button>
          {links("host")}
          <button type="button" className="danger" onClick={() => setAsking("delete")}>모임 지우기</button>
        </section>
      )}
      {asking && <Sheet {...sheet[asking]} onClose={() => setAsking(undefined)} />}
    </div>
  );
}
