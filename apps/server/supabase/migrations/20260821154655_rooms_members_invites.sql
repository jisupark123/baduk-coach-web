-- ─────────────────────────────────────────────────────────────
-- M2 — 방 · 멤버 · 초대 링크 · 색상 배정 · SGF 업로드 요청
-- ─────────────────────────────────────────────────────────────

create schema if not exists private;

-- 방당 동시 접속(멤버) 상한
create or replace function private.max_room_members()
returns int language sql immutable set search_path = '' as $$ select 5 $$;

-- ─────────────────────────────────────────────
-- rooms
-- ─────────────────────────────────────────────
create table public.rooms (
  id         uuid primary key default gen_random_uuid(),
  title      text not null default '새 복기실',
  owner_id   uuid not null references auth.users(id) on delete cascade,
  board_size int  not null default 19 check (board_size in (9, 13, 19)),

  locked     boolean not null default false,  -- 방장 잠금
  edit_mode  boolean not null default true,   -- 착수 토글 (빈 판 true / SGF false)
  view_index int     not null default 0,      -- 재생 위치 (방 전원 동기화)
  variation_session_id uuid,                  -- non-null 이면 변화도 모드

  sgf_meta   jsonb,                           -- SGF 대국 정보 (대국자·날짜·덤)
  created_at timestamptz not null default now()
);

create index rooms_owner_idx on public.rooms (owner_id);

-- ─────────────────────────────────────────────
-- room_members
-- ─────────────────────────────────────────────
create table public.room_members (
  room_id   uuid not null references public.rooms(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'editor' check (role in ('editor', 'viewer')),
  color     text not null,                    -- 방 내 고유 색 (커서·아바타·변화도 링)
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index room_members_user_idx on public.room_members (user_id);

-- ─────────────────────────────────────────────
-- room_invites : 초대 링크. 무기한 · 방장이 재발급으로 무효화
-- ─────────────────────────────────────────────
create table public.room_invites (
  token      text primary key default encode(extensions.gen_random_bytes(16), 'hex'),
  room_id    uuid not null references public.rooms(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  revoked    boolean not null default false,
  created_at timestamptz not null default now()
);

create index room_invites_room_idx on public.room_invites (room_id);

-- 방당 유효 토큰은 항상 1개 (재발급 시 이전 토큰을 revoke)
create unique index room_invites_one_active
  on public.room_invites (room_id) where revoked = false;

-- ─────────────────────────────────────────────
-- room_upload_requests : 멤버의 SGF 업로드 → 방장 승인 대기
--   SGF 는 작은 텍스트라 Storage 없이 원문을 그대로 보관한다.
--   방장이 허용하면 그 원문을 파싱해 board_ops 로 펼친다 (M6).
-- ─────────────────────────────────────────────
create table public.room_upload_requests (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  file_name    text not null,
  sgf_content  text not null check (octet_length(sgf_content) <= 1048576),
  status       text not null default 'pending'
                 check (status in ('pending', 'approved', 'rejected')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);

create index room_upload_requests_room_idx on public.room_upload_requests (room_id);

-- 방당 대기 요청은 1건. 검토 중에 다른 요청이 끼어들지 못한다.
create unique index room_upload_requests_one_pending
  on public.room_upload_requests (room_id) where status = 'pending';

-- ─────────────────────────────────────────────
-- 헬퍼 (RLS 재귀 회피: security definer + 비공개 스키마)
-- ─────────────────────────────────────────────
create or replace function private.is_room_member(p_room_id uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_room_owner(p_room_id uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.rooms r
    where r.id = p_room_id and r.owner_id = (select auth.uid())
  );
$$;

create or replace function private.can_edit_board(p_room_id uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1
    from public.rooms r
    join public.room_members m on m.room_id = r.id
    where r.id = p_room_id
      and m.user_id = (select auth.uid())
      and m.role = 'editor'
      and (r.locked = false or r.owner_id = (select auth.uid()))
  );
$$;

-- ─────────────────────────────────────────────
-- 색상 자동 배정
--   클라이언트에서 "빈 색 조회 → INSERT" 하면 동시 입장 시 같은 색이 나온다.
--   INSERT 시점에 DB 함수로 뽑아야 경합이 없다.
--   팔레트는 Tailwind 500 계열 8색: sky / emerald / amber / rose / violet / teal / orange / fuchsia
-- ─────────────────────────────────────────────
create or replace function private.pick_room_color(p_room_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  with palette(idx, hex) as (
    values (1, '#0ea5e9'), (2, '#10b981'), (3, '#f59e0b'), (4, '#f43f5e'),
           (5, '#8b5cf6'), (6, '#14b8a6'), (7, '#f97316'), (8, '#d946ef')
  ),
  used as (select color from public.room_members where room_id = p_room_id)
  select coalesce(
    (select hex from palette where hex not in (select color from used) order by idx limit 1),
    (select hex from palette order by random() limit 1)   -- 9번째부터 순환 재사용
  );
$$;

-- ─────────────────────────────────────────────
-- 방 생성 : 방 + 방장 멤버 + 초대 토큰을 한 트랜잭션으로
--   room_members 에는 INSERT 정책이 없으므로 security definer 로만 들어간다.
-- ─────────────────────────────────────────────
create or replace function public.create_room(
  p_title      text default null,
  p_board_size int  default 19
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room_id uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  insert into public.rooms (title, owner_id, board_size)
  values (coalesce(nullif(btrim(p_title), ''), '새 복기실'), v_user_id, p_board_size)
  returning id into v_room_id;

  insert into public.room_members (room_id, user_id, role, color)
  values (v_room_id, v_user_id, 'editor', private.pick_room_color(v_room_id));

  insert into public.room_invites (room_id, created_by)
  values (v_room_id, v_user_id);

  return v_room_id;
end; $$;

-- ─────────────────────────────────────────────
-- 초대 토큰으로 입장. 성공 시 room_id 반환
--   링크로 들어온 사람은 바로 editor (확정 사항). 통제는 방장 잠금으로 한다.
-- ─────────────────────────────────────────────
create or replace function public.join_room_by_invite(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room_id uuid;
  v_count   int;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  select room_id into v_room_id
    from public.room_invites
   where token = p_token and revoked = false;

  if v_room_id is null then
    raise exception 'invalid_invite';
  end if;

  -- 이미 멤버면 정원과 무관하게 재입장시킨다
  if exists (
    select 1 from public.room_members
     where room_id = v_room_id and user_id = v_user_id
  ) then
    return v_room_id;
  end if;

  -- 정원 검사. 동시 입장 경합은 아래 INSERT 가 직렬화하므로 재확인한다.
  select count(*) into v_count from public.room_members where room_id = v_room_id;
  if v_count >= private.max_room_members() then
    raise exception 'room_full';
  end if;

  insert into public.room_members (room_id, user_id, role, color)
  values (v_room_id, v_user_id, 'editor', private.pick_room_color(v_room_id))
  on conflict (room_id, user_id) do nothing;

  if (select count(*) from public.room_members where room_id = v_room_id)
       > private.max_room_members() then
    raise exception 'room_full';
  end if;

  return v_room_id;
end; $$;

-- ─────────────────────────────────────────────
-- 초대 링크 재발급 : 이전 토큰을 무효화하고 새 토큰 발급
-- ─────────────────────────────────────────────
create or replace function public.rotate_room_invite(p_room_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if not private.is_room_owner(p_room_id) then
    raise exception 'forbidden';
  end if;

  update public.room_invites set revoked = true
   where room_id = p_room_id and revoked = false;

  insert into public.room_invites (room_id, created_by)
  values (p_room_id, (select auth.uid()))
  returning token into v_token;

  return v_token;
end; $$;

-- ─────────────────────────────────────────────
-- 방장 위임
--   조건부 UPDATE 이므로 동시에 여러 명이 시도해도 하나만 성공한다.
-- ─────────────────────────────────────────────
create or replace function public.transfer_room_ownership(p_room_id uuid, p_new_owner uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_rows int;
begin
  if not exists (
    select 1 from public.room_members
     where room_id = p_room_id and user_id = p_new_owner
  ) then
    raise exception 'not_a_member';
  end if;

  update public.rooms set owner_id = p_new_owner
   where id = p_room_id and owner_id = (select auth.uid());

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end; $$;

-- ─────────────────────────────────────────────
-- RLS
-- ─────────────────────────────────────────────
alter table public.rooms                enable row level security;
alter table public.room_members         enable row level security;
alter table public.room_invites         enable row level security;
alter table public.room_upload_requests enable row level security;

-- rooms ──────────────────────────────────────
create policy "멤버는 방 조회" on public.rooms
  for select to authenticated
  using ( private.is_room_member(id) );

create policy "방 생성" on public.rooms
  for insert to authenticated
  with check ( owner_id = (select auth.uid()) );

-- 잠금 · 재생 위치 · 변화도 세션을 한 정책으로 통제 (M4·M5 에서 사용)
create policy "편집 가능자는 방 상태 변경" on public.rooms
  for update to authenticated
  using ( private.can_edit_board(id) or owner_id = (select auth.uid()) )
  with check ( true );

create policy "방장만 방 삭제" on public.rooms
  for delete to authenticated
  using ( owner_id = (select auth.uid()) );

-- room_members ───────────────────────────────
create policy "멤버 목록 조회" on public.room_members
  for select to authenticated
  using ( private.is_room_member(room_id) );

create policy "본인 정보 수정" on public.room_members
  for update to authenticated
  using ( user_id = (select auth.uid()) )
  with check ( user_id = (select auth.uid()) );

create policy "본인 퇴장 · 방장 추방" on public.room_members
  for delete to authenticated
  using ( user_id = (select auth.uid()) or private.is_room_owner(room_id) );
-- INSERT 정책 없음 → 입장은 create_room / join_room_by_invite RPC 로만

-- room_invites ───────────────────────────────
create policy "멤버는 초대 링크 조회" on public.room_invites
  for select to authenticated
  using ( private.is_room_member(room_id) );
-- INSERT · UPDATE 정책 없음 → 발급·재발급은 RPC 로만 (방장 검사 포함)

-- room_upload_requests ───────────────────────
create policy "멤버는 업로드 요청 조회" on public.room_upload_requests
  for select to authenticated
  using ( private.is_room_member(room_id) );

create policy "멤버는 업로드 요청 등록" on public.room_upload_requests
  for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and status = 'pending'
    and private.is_room_member(room_id)
  );

create policy "방장만 업로드 요청 처리" on public.room_upload_requests
  for update to authenticated
  using ( private.is_room_owner(room_id) )
  with check ( private.is_room_owner(room_id) );

create policy "요청자 취소 · 방장 정리" on public.room_upload_requests
  for delete to authenticated
  using ( requester_id = (select auth.uid()) or private.is_room_owner(room_id) );

-- ─────────────────────────────────────────────
-- Realtime — Broadcast from Database
--   postgres_changes 는 커넥션마다 RLS 를 재평가해 방이 늘면 급격히 느려진다.
--   트리거에서 realtime.send() 로 쏜다.
-- ─────────────────────────────────────────────

-- 토픽 문자열은 반드시 한 곳에서만 만든다 (TS 의 roomTopic() 과 일치해야 함)
create or replace function public.room_topic(p_room_id uuid)
returns text language sql immutable set search_path = '' as $$
  select 'room:' || p_room_id::text
$$;

-- 방 상태: 잠금 · 방장 · 재생 위치 · 착수 토글 · 변화도 세션
create or replace function public.notify_room_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'title',      new.title,
      'locked',     new.locked,
      'owner_id',   new.owner_id,
      'edit_mode',  new.edit_mode,
      'view_index', new.view_index,
      'variation_session_id', new.variation_session_id
    ),
    'room', public.room_topic(new.id), true
  );
  return null;
end; $$;

create trigger rooms_broadcast after update on public.rooms
  for each row when (old.* is distinct from new.*)
  execute function public.notify_room_change();

-- 멤버 입/퇴장 → 아바타 목록 갱신
create or replace function public.notify_member_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'members',
    public.room_topic(coalesce(new.room_id, old.room_id)), true);
  return null;
end; $$;

create trigger room_members_broadcast after insert or update or delete on public.room_members
  for each row execute function public.notify_member_change();

-- 업로드 요청 → 방장에게 승인 다이얼로그, 나머지에게 "검토 중" 안내
--   원문(sgf_content)은 페이로드에 싣지 않는다. id 만 흘리고 각자 SELECT 한다.
create or replace function public.notify_upload_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'id',           new.id,
      'requester_id', new.requester_id,
      'file_name',    new.file_name,
      'status',       new.status
    ),
    'upload', public.room_topic(new.room_id), true
  );
  return null;
end; $$;

create trigger room_upload_requests_broadcast after insert or update on public.room_upload_requests
  for each row execute function public.notify_upload_request();

-- ─────────────────────────────────────────────
-- Realtime 권한 — realtime.messages RLS
--   SELECT = 수신 (broadcast 받기 · presence 읽기)
--   INSERT = 송신 (커서 broadcast · presence track)
-- ─────────────────────────────────────────────
create or replace function private.topic_room_id(p_topic text)
returns uuid language sql immutable set search_path = '' as $$
  select nullif(split_part(p_topic, ':', 2), '')::uuid
$$;

create policy "멤버는 방 채널 수신" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and private.is_room_member( private.topic_room_id( (select realtime.topic()) ) )
  );

create policy "멤버는 방 채널 송신" on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and private.is_room_member( private.topic_room_id( (select realtime.topic()) ) )
  );

-- ─────────────────────────────────────────────
-- 실행 권한
--   트리거·헬퍼 전용 함수는 REST(rpc)로 노출될 이유가 없다.
-- ─────────────────────────────────────────────
revoke execute on function public.notify_room_change()     from public, anon, authenticated;
revoke execute on function public.notify_member_change()   from public, anon, authenticated;
revoke execute on function public.notify_upload_request()  from public, anon, authenticated;
