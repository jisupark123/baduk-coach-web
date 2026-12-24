-- ─────────────────────────────────────────────────────────────
-- user_roles : 회원의 역할. 한 사람이 여러 역할을 가질 수 있다
--
--   행이 없는 회원은 일반 회원(user)이다. 모두에게 해당하는 user 는 저장하지 않는다.
--   역할을 더할 때: 새 마이그레이션에서 app_role 에 값을 더하고, 필요한 정책 · 함수에서 private.has_role 로 판정한다.
--   리포트 작성자 목록(private.report_editors)은 admin 역할로 대신한다.
-- ─────────────────────────────────────────────────────────────

create type public.app_role as enum ('admin');

-- 본인 역할만 읽을 수 있다. 주고 빼는 것은 SQL 로만 한다 (API 쓰기 권한 없음)
create table public.user_roles (
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

alter table public.user_roles enable row level security;

create policy "본인 역할 조회" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.user_roles from anon, authenticated;
grant select on public.user_roles to authenticated;

-- 호출한 사람이 이 역할을 가졌는가. RLS 정책과 security definer 함수가 함께 쓴다
create function private.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles where user_id = (select auth.uid()) and role = p_role
  );
$$;

revoke execute on function private.has_role(public.app_role) from public, anon;
grant execute on function private.has_role(public.app_role) to authenticated;

-- ─────────────────────────────────────────────
-- 리포트 관리 권한을 admin 으로 옮긴다
-- ─────────────────────────────────────────────
drop policy "작성자 리포트 관리" on public.reports;
drop function public.is_report_editor();
drop table private.report_editors;

create policy "관리자 리포트 관리" on public.reports
  for all to authenticated
  using ((select private.has_role('admin')))
  with check ((select private.has_role('admin')));

-- ─────────────────────────────────────────────
-- 복기방 관리
--   rooms 의 조회 정책은 넓히지 않는다 — 넓히면 관리자가 멤버가 아닌 방의 화면과 수순까지 열린다.
--   목록에 필요한 값과 삭제만 함수로 연다.
-- ─────────────────────────────────────────────
create function public.admin_list_rooms()
returns table (
  id             uuid,
  owner_nickname text,
  board_size     int,
  member_count   int,
  is_member      boolean,
  created_at     timestamptz,
  last_active_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  return query
    select r.id,
           coalesce(p.nickname, ''),
           r.board_size,
           (select count(*)::int from public.room_members m where m.room_id = r.id),
           exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = (select auth.uid())),
           r.created_at,
           coalesce(a.last_active_at, r.created_at)
      from public.rooms r
      left join public.profiles p on p.id = r.owner_id
      left join private.room_activity a on a.room_id = r.id
     order by r.created_at desc;
end; $$;

-- 방을 지운다. 이미 없는 방이면 false
create function public.admin_delete_room(p_room_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  delete from public.rooms where id = p_room_id;
  return found;
end; $$;

revoke execute on function public.admin_list_rooms()      from public, anon;
revoke execute on function public.admin_delete_room(uuid) from public, anon;
grant execute on function public.admin_list_rooms()      to authenticated;
grant execute on function public.admin_delete_room(uuid) to authenticated;
