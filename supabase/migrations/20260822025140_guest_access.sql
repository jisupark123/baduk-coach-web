-- ─────────────────────────────────────────────────────────────
-- 게스트(익명) 입장
--   초대 링크로 들어오는 사람은 로그인 없이 참여할 수 있다.
--   Supabase 익명 로그인(signInAnonymously)을 써서 진짜 auth.users 행을 발급받는다.
--   그래야 room_members FK · realtime RLS · Presence key 가 회원과 똑같이 동작하고,
--   무엇보다 room_members.color 가 user_id 에 묶여 새로고침해도 같은 색이 유지된다.
--
--   익명 사용자도 JWT role 은 'authenticated' 다. 기존 정책은 그대로 통과하므로,
--   막아야 하는 곳(방 생성)에만 명시적으로 게스트 검사를 넣는다.
-- ─────────────────────────────────────────────────────────────

-- 표시용 플래그. 권한 판정은 JWT 로 하고, 이 컬럼은 UI 구분에만 쓴다.
alter table public.profiles add column is_guest boolean not null default false;

-- ─────────────────────────────────────────────
-- 게스트 판정 — auth.users 를 읽지 않고 JWT 클레임만 본다
-- ─────────────────────────────────────────────
create or replace function private.is_guest()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false);
$$;

-- ─────────────────────────────────────────────
-- 가입 트리거 — 익명 가입을 함께 처리
--   익명 사용자는 소셜 메타데이터가 없다. 이름은 방 입장 요청 시점에
--   '게스트 N' 으로 배정하므로 여기서는 빈 문자열로 남긴다.
-- ─────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_is_guest boolean := coalesce(new.is_anonymous, false);
begin
  insert into public.profiles (id, nickname, avatar_url, is_guest)
  values (
    new.id,
    case
      when v_is_guest then ''                       -- join_room_by_invite 가 채운다
      else coalesce(
        new.raw_user_meta_data ->> 'name',            -- google
        new.raw_user_meta_data ->> 'preferred_username',
        new.raw_user_meta_data ->> 'nickname',        -- kakao
        '기사'
      )
    end,
    coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture'
    ),
    v_is_guest
  )
  on conflict (id) do nothing;
  return new;
end; $$;

-- ─────────────────────────────────────────────
-- 게스트 이름 자동 배정
--   색상(pick_room_color)과 같은 방식 — 방 안에서 안 쓰이는 가장 작은 번호를 준다.
--   대기 중인 요청까지 포함해야 승인 화면에서 이름이 겹치지 않는다.
-- ─────────────────────────────────────────────
create or replace function private.pick_guest_nickname(p_room_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  with used as (
    select p.nickname
      from public.room_members m
      join public.profiles p on p.id = m.user_id
     where m.room_id = p_room_id
    union
    select p.nickname
      from public.room_join_requests r
      join public.profiles p on p.id = r.user_id
     where r.room_id = p_room_id and r.status = 'pending'
  )
  select '게스트 ' || n
    from generate_series(1, 1000) as n
   where '게스트 ' || n not in (select nickname from used)
   order by n
   limit 1;
$$;

-- ─────────────────────────────────────────────
-- 방 생성 — 게스트 금지
--   게스트는 초대받은 방에만 들어간다. 방을 만들려면 로그인해야 한다.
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

  if private.is_guest() then
    raise exception 'guest_forbidden';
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
-- 초대 토큰으로 입장 요청 — 이름 없는 게스트에게 '게스트 N' 을 붙여준다
--   방장은 승인 화면에서 이 이름으로 누구인지 구분한다.
-- ─────────────────────────────────────────────
create or replace function public.join_room_by_invite(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room_id uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  select room_id into v_room_id
    from public.room_invites
   where token = p_token;

  if v_room_id is null then
    raise exception 'invalid_invite';
  end if;

  -- 이미 멤버 — 승인 절차 없이 바로 입장
  if exists (
    select 1 from public.room_members
     where room_id = v_room_id and user_id = v_user_id
  ) then
    return jsonb_build_object('status', 'joined', 'room_id', v_room_id);
  end if;

  -- 아직 이름이 없는 게스트에게 방 안에서 겹치지 않는 번호를 준다.
  -- 두 게스트가 동시에 들어오면 같은 번호를 뽑을 수 있어 방 단위로 직렬화한다.
  if private.is_guest() then
    perform pg_advisory_xact_lock(hashtext('guest_nickname:' || v_room_id::text));

    update public.profiles
       set nickname = private.pick_guest_nickname(v_room_id), updated_at = now()
     where id = v_user_id and is_guest and nickname = '';
  end if;

  -- 대기 요청 등록. 이미 대기 중이면 부분 유니크 인덱스가 걸러낸다.
  insert into public.room_join_requests (room_id, user_id)
  values (v_room_id, v_user_id)
  on conflict do nothing;

  return jsonb_build_object('status', 'pending', 'room_id', v_room_id);
end; $$;
