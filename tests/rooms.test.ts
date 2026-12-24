import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { startLocalDb } from "../scripts/local-db.ts";
import { closeDb, db } from "../src/server/db.ts";
import * as rooms from "../src/server/rooms.ts";
import { GET as cleanup } from "../src/app/api/cleanup/route.ts";

const NOW = new Date("2026-12-23T22:00:00+09:00"), DATE = "2026-12-23";
const info = { title: "송년회", date: DATE, origin: "강남", walk: 10 };
let stop: () => Promise<void>;
beforeAll(async () => { const local = await startLocalDb({ port: 5611 }); stop = local.stop; process.env.DATABASE_URL = local.url; }, 40_000); // WASM으로 된 DB를 켜는 데 시간이 걸린다
afterAll(async () => { await closeDb(); await stop(); });
beforeEach(async () => { await db()`delete from rooms`; await db()`delete from rate_limits`; });

const code = (p: Promise<unknown>) => p.then(() => "성공", (e) => e.code ?? String(e));
async function room() {
  const r = await rooms.createRoom(info, NOW);
  const join = async (nickname: string, rest: object, now = NOW) => (await rooms.joinRoom(r.token, { nickname, buffer: 10, ...rest }, now)).memberToken;
  return { ...r, join, view: (memberToken?: string, now = NOW, hostToken?: string) => rooms.viewRoom(r.token, { member: memberToken, host: hostToken }, now) };
}

describe("방", () => {
  test("만들고, 방장만 바꾸고 지운다", async () => {
    const r = await room();
    expect(r.token).toMatch(/^[\w-]{22,}$/);
    expect((await r.view()).room).toEqual(info); expect((await r.view()).isHost).toBe(false); expect((await r.view(undefined, NOW, r.hostToken)).isHost).toBe(true);
    const me = await r.join("민수", { home: "모란" });
    expect(await code(rooms.updateRoom(r.token, me, { ...info, title: "x" }, NOW))).toBe("forbidden");
    expect(await code(rooms.updateRoom(r.token, undefined, { ...info, title: "x" }, NOW))).toBe("forbidden");
    await rooms.updateRoom(r.token, r.hostToken, { ...info, title: "바꿈" }, NOW);
    expect((await r.view()).room.title).toBe("바꿈");
    expect(await code(rooms.deleteRoom(r.token, me, NOW))).toBe("forbidden");
    await rooms.deleteRoom(r.token, r.hostToken, NOW);
    expect(await code(r.view())).toBe("not_found");
    expect(await db()`select * from participants`).toHaveLength(0);
  });
  test("다른 방의 방장은 바꿀 수 없다", async () => { const a = await room(), b = await room(); expect(await code(rooms.deleteRoom(a.token, b.hostToken, NOW))).toBe("forbidden"); });
  test("토큰 원본을 DB에 저장하지 않는다", async () => {
    const r = await room(), me = await r.join("민수", { home: "모란" });
    const dump = JSON.stringify([await db()`select * from rooms`, await db()`select * from participants`]);
    for (const t of [r.token, r.hostToken, me]) expect(dump).not.toContain(t);
  });
  test.each([[{ date: "2026-12-22" }], [{ date: "2028-01-01" }], [{ date: "2026-02-30" }], [{ origin: "없는역" }], [{ walk: 61 }], [{ walk: 1.5 }], [{ title: "가".repeat(31) }], [{ title: 3 }]])("잘못된 모임 정보 %j", async (bad) => {
    expect(await code(rooms.createRoom({ ...info, ...bad }, NOW))).toBe("invalid");
  });
  test("운행일이 끝나고 24시간 뒤부터 열리지 않고 지워진다", async () => {
    const r = await room(); await r.join("민수", { home: "모란" });
    await r.view(undefined, new Date("2026-12-25T03:59:59+09:00"));
    const end = new Date("2026-12-25T04:00:00+09:00");
    expect(await code(r.view(undefined, end))).toBe("not_found");
    await rooms.createRoom({ ...info, date: "2026-12-25" }, end);
    expect(await db()`select * from rooms`).toHaveLength(1); expect(await db()`select * from participants`).toHaveLength(0);
  });
});

describe("참여", () => {
  test("다른 사람의 집 근처 역과 경로는 응답에 없다", async () => {
    const r = await room(); const 민수 = await r.join("민수", { home: "모란" }); const 지연 = await r.join("지연", { home: "정왕" }); await r.join("현우", { home: "강남" });
    for (const v of [await r.view(민수), await r.view(undefined, NOW, r.hostToken), await r.view()]) {
      const others = JSON.stringify({ ...v, me: undefined });
      for (const s of ["모란", "정왕", "home", "journey", "8호선", "same_station", "buffer", "Deadline"]) expect(others).not.toContain(s);
    }
    expect(JSON.stringify(await r.view(민수))).not.toContain("정왕");
    expect((await r.view(민수)).me).toMatchObject({ nickname: "민수", home: "모란", buffer: 10, plan: { status: "ok" } });
    expect((await r.view(지연)).me?.home).toBe("정왕"); expect((await r.view()).me).toBeUndefined();
  });
  test("나갈 시각과 상태를 서버에서 계산한다", async () => {
    const r = await room(); const me = await r.join("민수", { home: "모란" }); await r.join("지연", { manual: "23:20" }); await r.join("현우", { home: "강남" });
    const { members } = await r.view(me, new Date("2026-12-23T23:50:00+09:00"));
    expect(members.map(({ id, ...m }) => m)).toEqual([
      { nickname: "민수", leaveAtSec: 85620, status: "leave_now", manual: false, mine: true }, { nickname: "지연", leaveAtSec: 84000, status: "passed", manual: true, mine: false }, { nickname: "현우", leaveAtSec: undefined, status: "unavailable", manual: false, mine: false },
    ]);
  });
  test("출발 표시는 본인만 하고 취소할 수 있다", async () => {
    const r = await room(); const a = await r.join("민수", { home: "모란" }), b = await r.join("지연", { home: "정왕" });
    await rooms.setDeparted(r.token, a, true, NOW);
    expect((await r.view(b)).members.map((m) => m.status)).toEqual(["departed", "relaxed"]);
    await rooms.setDeparted(r.token, a, false, NOW);
    expect((await r.view(b)).members[0].status).toBe("relaxed");
    expect(await code(rooms.setDeparted(r.token, r.hostToken, true, NOW))).toBe("forbidden");
  });
  test("출발역이나 날짜를 바꾸면 출발 표시를 지운다", async () => {
    const r = await room(); const a = await r.join("민수", { home: "모란" }); await rooms.setDeparted(r.token, a, true, NOW);
    await rooms.updateRoom(r.token, r.hostToken, { ...info, title: "이름만" }, NOW); expect((await r.view()).members[0].status).toBe("departed");
    await rooms.updateRoom(r.token, r.hostToken, { ...info, origin: "교대" }, NOW); expect((await r.view()).members[0].status).toBe("relaxed");
  });
  test("본인 정보만 바꾸고 지운다", async () => {
    const r = await room(); const a = await r.join("민수", { home: "모란" }), b = await r.join("지연", { home: "정왕" });
    await rooms.updateMember(r.token, a, { nickname: "민수2", manual: "00:20", buffer: 5 }, NOW);
    expect((await r.view(a)).me).toMatchObject({ nickname: "민수2", manual: "00:20", home: undefined }); expect((await r.view(b)).me?.nickname).toBe("지연");
    await rooms.leaveRoom(r.token, a, NOW);
    expect((await r.view(b)).members.map((m) => m.nickname)).toEqual(["지연"]); expect(await code(rooms.leaveRoom(r.token, a, NOW))).toBe("forbidden");
    const other = await room(); expect(await code(rooms.leaveRoom(other.token, b, NOW))).toBe("forbidden");
  });
  test.each([[{ nickname: " " }], [{ nickname: "가".repeat(13) }], [{ home: "문산" }], [{ manual: "23:00" }], [{ home: undefined }], [{ home: undefined, manual: "25:00" }], [{ buffer: 7 }]])("잘못된 참여 정보 %j", async (bad) => {
    const r = await room(); expect(await code(rooms.joinRoom(r.token, { nickname: "민수", home: "모란", buffer: 10, ...bad }, NOW))).toBe("invalid");
  });
  test("동시에 들어와도 12명을 넘지 않는다", async () => {
    const r = await room(); const res = await Promise.all(Array.from({ length: 15 }, (_, i) => code(r.join(`사람${i}`, { home: "모란" }))));
    expect(res.filter((x) => x === "성공")).toHaveLength(12); expect(res.filter((x) => x === "full")).toHaveLength(3);
  });
  test("DB도 역과 직접 입력 중 정확히 하나만 받는다", async () => {
    const r = await room(); await r.join("민수", { home: "모란" });
    await expect(db()`update participants set manual_leave_sec = 80000`).rejects.toThrow(/check/); await expect(db()`update participants set home_station_id = null`).rejects.toThrow(/check/);
  });
});

describe("복구 링크", () => {
  test("맞는 토큰만 받고, 새로 만들면 이전 것은 못 쓴다", async () => {
    const r = await room(); const a = await r.join("민수", { home: "모란" });
    await rooms.checkRecovery(r.token, "member", a, NOW); await rooms.checkRecovery(r.token, "host", r.hostToken, NOW);
    expect(await code(rooms.checkRecovery(r.token, "host", a, NOW))).toBe("forbidden"); expect(await code(rooms.checkRecovery(r.token, "member", "x", NOW))).toBe("forbidden");
    const fresh = await rooms.reissue(r.token, "member", a, NOW);
    expect(await code(rooms.checkRecovery(r.token, "member", a, NOW))).toBe("forbidden"); expect((await r.view(fresh)).me?.nickname).toBe("민수");
    const host = await rooms.reissue(r.token, "host", r.hostToken, NOW); expect((await r.view(undefined, NOW, host)).isHost).toBe(true); expect((await r.view(undefined, NOW, r.hostToken)).isHost).toBe(false);
  });
});

describe("캘린더", () => {
  test("10분 동안만 열리고 집 근처 역이 없다", async () => {
    const r = await room(); const a = await r.join("민수", { home: "모란" }); const ticket = await rooms.calendarTicket(r.token, a, NOW);
    expect(ticket).not.toBe(a);
    const ics = await rooms.calendarFile(ticket, new Date(NOW.getTime() + 599_000)); // 여러 번 받을 수 있다
    expect(await rooms.calendarFile(ticket, NOW)).toContain("BEGIN:VEVENT"); expect(ics).toContain("DTSTART:20261223T144700Z"); expect(ics).not.toContain("모란"); expect(ics).not.toContain(a);
    expect(await code(rooms.calendarFile(ticket, new Date(NOW.getTime() + 600_000)))).toBe("not_found");
  });
  test("시각을 모르면 만들지 않는다", async () => { const r = await room(); expect(await code(rooms.calendarTicket(r.token, await r.join("현우", { home: "강남" }), NOW))).toBe("invalid"); });
});

test("같은 곳에서 너무 많이 부르면 막고, 한 시간 뒤 풀린다", async () => {
  for (let i = 0; i < 10; i++) await rooms.limit("create", "1.2.3.4", NOW);
  expect(await code(rooms.limit("create", "1.2.3.4", NOW))).toBe("too_many");
  await rooms.limit("create", "5.6.7.8", NOW); await rooms.limit("join", "1.2.3.4", NOW);
  expect(JSON.stringify(await db()`select * from rate_limits`)).not.toContain("1.2.3.4");
  await rooms.limit("create", "1.2.3.4", new Date(NOW.getTime() + 3_600_000));
});
test("모든 테이블에 RLS가 켜져 있다", async () => {
  const t = await db()`select relname, relrowsecurity as on from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace`;
  expect(t.length).toBe(4); expect(t.every((x) => x.on)).toBe(true);
});

describe("만료된 자료 지우기", () => {
  const call = (authorization?: string) => cleanup(new Request("http://localhost/api/cleanup", { headers: authorization ? { authorization } : {} }));
  const counts = async () => (await db()`select (select count(*)::int from rooms) as rooms, (select count(*)::int from participants) as people, (select count(*)::int from calendar_tickets) as tickets, (select count(*)::int from rate_limits) as limits`)[0];
  test("만료된 방과 참여자, 티켓, 호출 기록만 지운다", async () => {
    const old = await room(), live = await room(), me = await old.join("민수", { home: "모란" }), other = await live.join("영희", { home: "모란" });
    await rooms.calendarTicket(live.token, other, NOW); await rooms.limit("create", "1.1.1.1", NOW);
    await db()`update rooms set expires_at = ${NOW} where token_hash = (select token_hash from rooms order by created_at limit 1)`;
    expect(await counts()).toEqual({ rooms: 2, people: 2, tickets: 1, limits: 1 });
    await rooms.deleteExpired(NOW);
    expect(await counts()).toEqual({ rooms: 1, people: 1, tickets: 1, limits: 1 });
    expect(await code(rooms.viewRoom(old.token, { member: me }, NOW))).toBe("not_found"); expect((await live.view(other)).room.title).toBe("송년회");
    await rooms.deleteExpired(new Date(NOW.getTime() + 2 * 3_600_000));
    expect(await counts()).toMatchObject({ tickets: 0, limits: 0 });
  });
  test("정해 둔 비밀값을 보낸 요청만 받는다", async () => {
    await room(); await db()`update rooms set expires_at = '2020-01-01'`;
    delete process.env.CRON_SECRET;
    expect((await call("Bearer undefined")).status).toBe(401); expect((await call("Bearer ")).status).toBe(401);
    process.env.CRON_SECRET = "시험용-비밀값".replace(/[^\w-]/g, "x");
    expect((await call()).status).toBe(401); expect((await call("Bearer wrong")).status).toBe(401);
    expect((await counts()).rooms).toBe(1);
    expect((await call(`Bearer ${process.env.CRON_SECRET}`)).status).toBe(200);
    expect((await counts()).rooms).toBe(0);
    delete process.env.CRON_SECRET;
  });
});
