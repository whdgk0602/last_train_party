create table rooms (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  host_token_hash text not null,
  title text not null check (char_length(title) <= 30),
  service_date date not null,
  origin_station_id text not null,
  walk_minutes int not null check (walk_minutes between 0 and 60),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on rooms (expires_at);

create table participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 12),
  home_station_id text,
  manual_leave_sec int check (manual_leave_sec between 14400 and 100799),
  buffer_minutes int not null check (buffer_minutes in (5, 10, 15)),
  departed_at timestamptz,
  edit_token_hash text not null unique,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  constraint home_or_manual_check check (num_nonnulls(home_station_id, manual_leave_sec) = 1)
);
create index on participants (room_id);

create table calendar_tickets (
  token_hash text primary key,
  participant_id uuid not null references participants on delete cascade,
  expires_at timestamptz not null
);

create table rate_limits (
  key_hash text primary key,
  window_start timestamptz not null,
  count int not null
);

-- 브라우저에서 직접 접근하지 못하게 한다. 정책이 없으므로 서버 계정만 읽고 쓴다.
alter table rooms enable row level security;
alter table participants enable row level security;
alter table calendar_tickets enable row level security;
alter table rate_limits enable row level security;

do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on rooms, participants, calendar_tickets, rate_limits from anon, authenticated;
  end if;
  -- 새 방이 만들어지지 않아도 만료된 방이 지워지게 한다. Supabase에만 있다.
  if exists (select from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('delete-expired', '*/30 * * * *', $job$
      delete from public.rooms where expires_at <= now();
      delete from public.calendar_tickets where expires_at <= now();
      delete from public.rate_limits where window_start <= now() - interval '1 hour';
    $job$);
  end if;
end $$;
