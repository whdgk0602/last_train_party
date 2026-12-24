import { createHash, createHmac, randomBytes } from "node:crypto";
import type { ISql } from "postgres";
import { leaveEvent } from "../core/calendar/ics.ts";
import { fromManual, fromTimetable, serviceSecondsAt, statusOf, type Departure } from "../core/departure/departure.ts";
import { roomTitle, type MemberView } from "../core/gathering/gathering.ts";
import { clock } from "../core/service-day/format.ts";
import { serviceDateOf } from "../core/service-day/service-day.ts";
import { db } from "./db.ts";
import { dataDate, isDate, isStation, planFor, type PlanView } from "./plan.ts";

export type ErrorCode = "invalid" | "forbidden" | "not_found" | "full" | "too_many";
export class RoomError extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode, message: string) { super(message); this.code = code; }
}
const invalid = (message: string) => new RoomError("invalid", message);
const forbidden = () => new RoomError("forbidden", "바꿀 수 있는 권한이 없어요. 내 링크로 다시 열어주세요.");

export interface RoomInfo { title: string; date: string; origin: string; walk: number }
export interface MyView { nickname: string; home?: string; manual?: string; buffer: number; departed: boolean; plan?: PlanView }
export interface RoomView { now: string; room: RoomInfo; isHost: boolean; dataDate: string; members: MemberView[]; me?: MyView }
export type Role = "host" | "member";

const LAST_DATE = "2027-12-31"; // 공휴일 목록이 있는 마지막 날
const MAX_MEMBERS = 12;
const TICKET_MS = 10 * 60_000;
const HOUR_MS = 3_600_000;
const LIMITS = { create: 10, join: 30 };

/** 192비트 임의 토큰. DB에는 해시만 둔다. */
const newToken = () => randomBytes(24).toString("base64url");
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const oneLine = (v: unknown) => (typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, (c) => (c === "\u200d" ? c : " ")).trim() : undefined);
const length = (s: string) => [...s].length;

interface RoomRow { id: string; title: string; date: string; origin: string; walk: number; host_token_hash: string }
interface MemberRow { id: string; nickname: string; home: string | null; manual: number | null; buffer: number; departed: boolean; edit_token_hash: string }

function readInfo(body: unknown, now: Date, currentDate?: string): RoomInfo {
  const b = (body ?? {}) as Record<string, unknown>;
  const title = oneLine(b.title ?? "");
  if (title === undefined || length(title) > 30) throw invalid("모임 이름은 30자까지 쓸 수 있어요.");
  if (typeof b.date !== "string" || !isDate(b.date) || (b.date < serviceDateOf(now) && b.date !== currentDate) || b.date > LAST_DATE) throw invalid("오늘부터 2027년 말까지의 날짜를 골라주세요.");
  if (!isStation(b.origin)) throw invalid("모임 장소의 역을 골라주세요.");
  if (!Number.isInteger(b.walk) || (b.walk as number) < 0 || (b.walk as number) > 60) throw invalid("역까지 걷는 시간은 0분에서 60분 사이로 입력해 주세요.");
  return { title, date: b.date, origin: b.origin, walk: b.walk as number };
}

function readMember(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  const nickname = oneLine(b.nickname);
  if (!nickname || length(nickname) > 12) throw invalid("별명을 12자까지 입력해 주세요.");
  if (![5, 10, 15].includes(b.buffer as number)) throw invalid("여유 시간을 골라주세요.");
  const buffer = b.buffer as number;
  if ((b.home === undefined) === (b.manual === undefined)) throw invalid("집 근처 역과 나갈 시각 중 하나를 입력해 주세요.");
  if (b.home !== undefined) {
    if (!isStation(b.home)) throw invalid("지원하지 않는 역이에요. 나갈 시각을 직접 입력해 주세요.");
    return { nickname, buffer, home: b.home, manual: null };
  }
  const manual = typeof b.manual === "string" ? fromManual(b.manual) : undefined;
  if (!manual) throw invalid("나갈 시각을 입력해 주세요.");
  return { nickname, buffer, home: null, manual: manual.leaveAtSec };
}

/** 운행일이 끝나는 다음 날 04시에서 24시간 뒤 */
const expiryOf = (date: string) => new Date(Date.parse(`${date}T04:00:00+09:00`) + 48 * HOUR_MS);

async function findRoom(token: string, now: Date, sql: ISql = db()): Promise<RoomRow> {
  const [room] = await sql<RoomRow[]>`
    select id, title, service_date::text as date, origin_station_id as origin, walk_minutes as walk, host_token_hash
    from rooms where token_hash = ${hash(token)} and expires_at > ${now}`;
  if (!room) throw new RoomError("not_found", "없거나 이미 끝난 모임이에요.");
  return room;
}
async function asHost(token: string, hostToken: string | undefined, now: Date) {
  const room = await findRoom(token, now);
  if (!hostToken || room.host_token_hash !== hash(hostToken)) throw forbidden();
  return room;
}
async function asMember(token: string, memberToken: string | undefined, now: Date) {
  const room = await findRoom(token, now);
  const [member] = memberToken ? await members(room.id, hash(memberToken)) : [];
  if (!member) throw forbidden();
  return { room, member };
}
const members = (roomId: string, tokenHash?: string) => db()<MemberRow[]>`
  select id, nickname, home_station_id as home, manual_leave_sec as manual, buffer_minutes as buffer, departed_at is not null as departed, edit_token_hash
  from participants where room_id = ${roomId} ${tokenHash ? db()`and edit_token_hash = ${tokenHash}` : db()``} order by created_at, id`;

function resolve(room: RoomRow, m: MemberRow): { plan?: PlanView; departure?: Departure } {
  if (m.manual !== null) return { departure: { source: "manual", leaveAtSec: m.manual } };
  const plan = planFor({ origin: room.origin, home: m.home, date: room.date });
  if ("error" in plan) return {}; // 새 시간표에서 역이 빠진 경우
  return { plan, departure: plan.status === "ok" ? fromTimetable(plan.journey.legs[0].dep, room.walk, m.buffer) : undefined };
}

export async function createRoom(body: unknown, now: Date) {
  const r = readInfo(body, now), token = newToken(), hostToken = newToken();
  await db()`delete from rooms where expires_at <= ${now}`;
  await db()`insert into rooms (token_hash, host_token_hash, title, service_date, origin_station_id, walk_minutes, expires_at)
    values (${hash(token)}, ${hash(hostToken)}, ${r.title}, ${r.date}, ${r.origin}, ${r.walk}, ${expiryOf(r.date)})`;
  return { token, hostToken };
}

export async function updateRoom(token: string, hostToken: string | undefined, body: unknown, now: Date) {
  const room = await asHost(token, hostToken, now), r = readInfo(body, now, room.date);
  await db().begin(async (sql) => {
    await sql`update rooms set title = ${r.title}, service_date = ${r.date}, origin_station_id = ${r.origin}, walk_minutes = ${r.walk}, expires_at = ${expiryOf(r.date)} where id = ${room.id}`;
    if (r.date !== room.date || r.origin !== room.origin) await sql`update participants set departed_at = null where room_id = ${room.id}`;
  });
}
export async function deleteRoom(token: string, hostToken: string | undefined, now: Date) {
  await db()`delete from rooms where id = ${(await asHost(token, hostToken, now)).id}`;
}

export async function viewRoom(token: string, auth: { host?: string; member?: string }, now: Date): Promise<RoomView> {
  const room = await findRoom(token, now), nowSec = serviceSecondsAt(now, room.date);
  const mineHash = auth.member && hash(auth.member);
  let me: MyView | undefined;
  const list = (await members(room.id)).map((m): MemberView => {
    const { plan, departure } = resolve(room, m), mine = m.edit_token_hash === mineHash;
    if (mine) me = { nickname: m.nickname, home: m.home ?? undefined, manual: m.manual === null ? undefined : clock(m.manual), buffer: m.buffer, departed: m.departed, plan };
    return { id: m.id, nickname: m.nickname, leaveAtSec: departure?.leaveAtSec, status: statusOf(departure, nowSec, m.departed), manual: m.manual !== null, mine };
  });
  return {
    now: now.toISOString(), room: { title: room.title, date: room.date, origin: room.origin, walk: room.walk },
    isHost: !!auth.host && room.host_token_hash === hash(auth.host), dataDate: dataDate(), members: list, me,
  };
}

export async function joinRoom(token: string, body: unknown, now: Date) {
  const m = readMember(body), memberToken = newToken();
  await db().begin(async (sql) => {
    const room = await findRoom(token, now, sql);
    await sql`select 1 from rooms where id = ${room.id} for update`; // 동시에 들어와도 인원을 지킨다
    const [{ count }] = await sql`select count(*)::int as count from participants where room_id = ${room.id}`;
    if (count >= MAX_MEMBERS) throw new RoomError("full", `한 모임에는 ${MAX_MEMBERS}명까지 참여할 수 있어요.`);
    await sql`insert into participants (room_id, nickname, home_station_id, manual_leave_sec, buffer_minutes, edit_token_hash)
      values (${room.id}, ${m.nickname}, ${m.home}, ${m.manual}, ${m.buffer}, ${hash(memberToken)})`;
  });
  return { memberToken };
}
export async function updateMember(token: string, memberToken: string | undefined, body: unknown, now: Date) {
  const { member } = await asMember(token, memberToken, now), m = readMember(body);
  await db()`update participants set nickname = ${m.nickname}, home_station_id = ${m.home}, manual_leave_sec = ${m.manual}, buffer_minutes = ${m.buffer}, updated_at = ${now} where id = ${member.id}`;
}
export async function setDeparted(token: string, memberToken: string | undefined, departed: boolean, now: Date) {
  const { member } = await asMember(token, memberToken, now);
  await db()`update participants set departed_at = ${departed ? now : null}, updated_at = ${now} where id = ${member.id}`;
}
export async function leaveRoom(token: string, memberToken: string | undefined, now: Date) {
  await db()`delete from participants where id = ${(await asMember(token, memberToken, now)).member.id}`;
}

export async function checkRecovery(token: string, role: Role, secret: string, now: Date) {
  await (role === "host" ? asHost : asMember)(token, secret, now);
}
/** 해시만 저장하므로 링크를 다시 보여줄 수 없다. 새로 만들고 이전 토큰은 못 쓰게 한다. */
export async function reissue(token: string, role: Role, secret: string | undefined, now: Date) {
  const fresh = newToken();
  if (role === "host") await db()`update rooms set host_token_hash = ${hash(fresh)} where id = ${(await asHost(token, secret, now)).id}`;
  else await db()`update participants set edit_token_hash = ${hash(fresh)} where id = ${(await asMember(token, secret, now)).member.id}`;
  return fresh;
}

export async function calendarTicket(token: string, memberToken: string | undefined, now: Date) {
  const { room, member } = await asMember(token, memberToken, now);
  if (!resolve(room, member).departure) throw invalid("나갈 시각을 몰라서 일정을 만들 수 없어요.");
  const ticket = newToken();
  await db()`delete from calendar_tickets where expires_at <= ${now}`;
  await db()`insert into calendar_tickets (token_hash, participant_id, expires_at) values (${hash(ticket)}, ${member.id}, ${new Date(now.getTime() + TICKET_MS)})`;
  return ticket;
}
export async function calendarFile(ticket: string, now: Date) {
  const [row] = await db()<(MemberRow & { title: string; date: string; origin: string; walk: number })[]>`
    select p.id, p.home_station_id as home, p.manual_leave_sec as manual, p.buffer_minutes as buffer,
      r.title, r.service_date::text as date, r.origin_station_id as origin, r.walk_minutes as walk
    from calendar_tickets t join participants p on p.id = t.participant_id join rooms r on r.id = p.room_id
    where t.token_hash = ${hash(ticket)} and t.expires_at > ${now}`;
  const departure = row && resolve({ ...row, host_token_hash: "" }, row).departure;
  if (!departure) throw new RoomError("not_found", "열 수 있는 시간이 지났어요. 모임 화면에서 다시 눌러주세요.");
  return leaveEvent({ uid: row.id, title: roomTitle(row.title, row.date), serviceDate: row.date, leaveAtSec: departure.leaveAtSec, now });
}

/** 새 방이나 티켓이 만들어지지 않아도 만료된 자료가 남지 않게 하루 한 번 부른다. */
export async function deleteExpired(now: Date) {
  await db()`delete from rooms where expires_at <= ${now}`;
  await db()`delete from calendar_tickets where expires_at <= ${now}`;
  await db()`delete from rate_limits where window_start <= ${new Date(now.getTime() - HOUR_MS)}`;
}

/** 한 시간 동안의 호출 수를 센다. IP는 서버만 아는 값으로 해시해 한 시간 뒤 지운다. */
export async function limit(kind: keyof typeof LIMITS, ip: string, now: Date) {
  const key = createHmac("sha256", process.env.DATABASE_URL ?? "").update(`${kind} ${ip}`).digest("hex"), old = new Date(now.getTime() - HOUR_MS);
  await db()`delete from rate_limits where window_start <= ${old}`;
  const [{ count }] = await db()`insert into rate_limits (key_hash, window_start, count) values (${key}, ${now}, 1)
    on conflict (key_hash) do update set count = rate_limits.count + 1 returning count`;
  if (count > LIMITS[kind]) throw new RoomError("too_many", "요청이 너무 많아요. 한 시간 뒤에 다시 시도해 주세요.");
}
