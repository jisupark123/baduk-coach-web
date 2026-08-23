-- ─────────────────────────────────────────────────────────────
-- M5 — 변화도(놓아보기) : 방 공유 분기 · 휴발성
--
--   메인 수순(board_ops)과 섞지 않는다. 변화도는 세션 종료 시 통째로 폐기되고
--   번호 체계도 분기 시작점부터 1번이라 수명·축이 다르다. 섞어 두면 board_ops
--   재생 때마다 걸러내야 한다. OCC 패턴·트리거·RLS 는 board_ops 와 똑같이 간다.
-- ─────────────────────────────────────────────────────────────

-- 배너에 "누가 놓아보기를 열었는지"를 띄운다. 세션 id 만으로는 사람을 특정할 수 없다.
alter table public.rooms add column variation_started_by uuid references auth.users(id) on delete set null;

-- ─────────────────────────────────────────────
-- variation_ops : 분기 수순. (room_id, session_id, seq) 가 시퀀서다.
--   seq 는 분기 시작점 기준 1 부터. 원본의 view_index 와는 다른 축이다.
--
--   기본키가 곧 OCC 토큰이다 — 두 사람이 같은 seq 로 동시에 INSERT 하면
--   뒤에 온 쪽이 23505 로 튕기고, 클라이언트가 서버 것을 받아 다시 계산한다.
-- ─────────────────────────────────────────────
create table public.variation_ops (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  session_id uuid not null,
  seq        int  not null check (seq > 0),
  actor_id   uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('play', 'pass')),
  payload    jsonb not null,                 -- play: { y, x, stone } · pass: { stone }
  created_at timestamptz not null default now(),
  primary key (room_id, session_id, seq)
);

-- ─────────────────────────────────────────────
-- 변화도 중에는 재생 위치를 잠근다 (M5 결정)
--
--   분기의 기준 수순은 "진입 시점의 view_index" 하나뿐이다. 별도 컬럼을 두는 대신
--   변화도가 살아 있는 동안 view_index 를 못 움직이게 막아 그 값이 곧 기준이 되게 한다.
--   나가면서(변화도 해제와 같은 UPDATE) 옮기는 것은 허용한다 — SGF 적재가 그 경로다.
-- ─────────────────────────────────────────────
create or replace function public.guard_room_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.edit_mode is distinct from old.edit_mode
     and old.owner_id <> (select auth.uid()) then
    raise exception 'forbidden_edit_mode';
  end if;

  if old.variation_session_id is not null
     and new.variation_session_id is not null
     and new.view_index is distinct from old.view_index then
    raise exception 'variation_locked_view';
  end if;

  return new;
end; $$;

-- ─────────────────────────────────────────────
-- enter_variation : 방 전체를 분기로 들여보낸다.
--   조건부 UPDATE 라 동시에 여러 명이 눌러도 세션은 하나만 열린다.
--   이미 열려 있으면 그 세션 id 를 그대로 돌려준다 (재진입이 아니라 합류다).
-- ─────────────────────────────────────────────
create or replace function public.enter_variation(p_room_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room    public.rooms%rowtype;
  v_session uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;

  if not found then
    raise exception 'room_not_found';
  end if;

  if not private.can_edit_board(p_room_id) then
    raise exception 'forbidden';
  end if;

  if v_room.variation_session_id is not null then
    return v_room.variation_session_id;
  end if;

  -- 이전 세션이 정리되지 못하고 남았을 수 있다 (탭이 그냥 죽은 경우).
  -- 새 세션 id 라 섞이지는 않지만 영영 남으므로 여기서 쓸어 낸다.
  delete from public.variation_ops where room_id = p_room_id;

  v_session := gen_random_uuid();

  update public.rooms
     set variation_session_id = v_session, variation_started_by = v_user_id
   where id = p_room_id;

  return v_session;
end; $$;

-- ─────────────────────────────────────────────
-- exit_variation : 세션을 통째로 버리고 전원 원본으로 복귀시킨다.
--   분기는 휴발성이다. 나가면 아무것도 남지 않는다.
-- ─────────────────────────────────────────────
create or replace function public.exit_variation(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  perform 1 from public.rooms where id = p_room_id for update;

  if not found then
    raise exception 'room_not_found';
  end if;

  if not private.can_edit_board(p_room_id) then
    raise exception 'forbidden';
  end if;

  delete from public.variation_ops where room_id = p_room_id;

  update public.rooms
     set variation_session_id = null, variation_started_by = null
   where id = p_room_id;
end; $$;

-- ─────────────────────────────────────────────
-- SGF 적재는 변화도까지 갈아엎는다.
--   새 기보가 들어오면 분기가 딛고 선 원본 자체가 사라진다. 남겨 두면
--   엉뚱한 반상 위에 분기가 얹히고, view_index 잠금 트리거에도 걸린다.
-- ─────────────────────────────────────────────
create or replace function public.load_sgf_game(
  p_room_id    uuid,
  p_request_id uuid,
  p_ops        jsonb,   -- [{ kind, payload }, ...] · 배열 순서가 곧 수순이다
  p_meta       jsonb    -- rooms.sgf_meta 에 그대로 들어간다
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_total   int;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  -- 기보 교체는 방장만. 승인 정책(RLS)과 같은 판정이다
  if not private.is_room_owner(p_room_id) then
    raise exception 'forbidden';
  end if;

  if jsonb_typeof(p_ops) <> 'array' then
    raise exception 'invalid_ops';
  end if;

  -- 적재 도중의 착수와 직렬화한다 (play_main_move 와 같은 잠금)
  perform 1 from public.rooms where id = p_room_id for update;

  if not found then
    raise exception 'room_not_found';
  end if;

  -- pending 일 때만 진행한다. 허용 버튼을 두 번 눌러도 적재는 한 번이다
  update public.room_upload_requests
     set status = 'approved', resolved_at = now()
   where id = p_request_id and room_id = p_room_id and status = 'pending';

  if not found then
    raise exception 'not_pending';
  end if;

  -- 새 기보가 이전 수순을 통째로 대체한다. 되돌릴 수 없다 (확인창은 클라이언트가 띄운다)
  delete from public.board_ops      where room_id = p_room_id;
  delete from public.room_snapshots where room_id = p_room_id;
  delete from public.variation_ops  where room_id = p_room_id;

  insert into public.board_ops (room_id, seq, actor_id, kind, payload)
  select p_room_id, t.ord, v_user_id, t.op ->> 'kind', t.op -> 'payload'
    from jsonb_array_elements(p_ops) with ordinality as t(op, ord);

  get diagnostics v_total = row_count;

  -- 불러온 기보는 재생이 기본이다 — 착수 토글을 끄고 첫 수로 되감는다
  update public.rooms
     set sgf_meta = p_meta,
         edit_mode = false,
         view_index = 0,
         variation_session_id = null,
         variation_started_by = null
   where id = p_room_id;

  -- 수순이 통째로 바뀌었다. op 단위 이어붙이기로는 따라올 수 없으니 전원 재동기화를 지시한다
  perform realtime.send(
    jsonb_build_object('total', v_total, 'actor_id', v_user_id),
    'board_reset', public.room_topic(p_room_id), true
  );

  return jsonb_build_object('total', v_total);
end; $$;

-- ─────────────────────────────────────────────
-- Realtime
--   분기 진입·이탈은 rooms 트리거의 'room' 이벤트에 이미 실려 나간다.
--   여기서는 분기 착수만 쏜다.
-- ─────────────────────────────────────────────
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
      'variation_session_id', new.variation_session_id,
      'variation_started_by', new.variation_started_by
    ),
    'room', public.room_topic(new.id), true
  );
  return null;
end; $$;

create or replace function public.notify_variation_op()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'session_id', new.session_id,
      'seq',        new.seq,
      'actor_id',   new.actor_id,
      'kind',       new.kind,
      'payload',    new.payload
    ),
    'variation_op', public.room_topic(new.room_id), true
  );
  return null;
end; $$;

create trigger variation_ops_broadcast after insert on public.variation_ops
  for each row execute function public.notify_variation_op();

-- ─────────────────────────────────────────────
-- RLS
--   INSERT 만 직접 연다 — OCC 를 기본키 충돌(23505)로 받으려면 RPC 를 거치면 안 된다.
--   DELETE 정책은 두지 않는다. 분기 폐기는 exit_variation 안에서만 일어난다.
-- ─────────────────────────────────────────────
alter table public.variation_ops enable row level security;

create policy "멤버는 변화도 조회" on public.variation_ops
  for select to authenticated
  using ( private.is_room_member(room_id) );

create policy "편집 가능자는 변화도 착수" on public.variation_ops
  for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and private.can_edit_board(room_id)
    -- 열려 있는 세션에만 쓸 수 있다. 나간 뒤 늦게 도착한 착수를 막는다
    and session_id = (select r.variation_session_id from public.rooms r where r.id = room_id)
  );

-- ─────────────────────────────────────────────
-- 실행 권한 — 트리거 전용 함수는 REST 로 노출하지 않는다
-- ─────────────────────────────────────────────
revoke execute on function public.notify_variation_op() from public, anon, authenticated;
revoke execute on function public.enter_variation(uuid) from public, anon;
revoke execute on function public.exit_variation(uuid)  from public, anon;
