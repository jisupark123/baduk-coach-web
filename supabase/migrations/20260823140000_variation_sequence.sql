-- ─────────────────────────────────────────────────────────────
-- M5 (보강) — 참고도 수순 이동 · 중간 착수 절단
--
--   참고도에도 방 전원이 공유하는 재생 위치가 생겼다. 위치가 생기면 "중간에서 두면
--   뒤가 잘린다"도 따라오고, 절단·착수·위치 갱신은 한 트랜잭션이어야 한다.
--   그래서 분기 쓰기 경로를 기본키 충돌 OCC 에서 play_main_move 와 같은
--   "위치 토큰 OCC" 로 옮긴다. 기본키는 마지막 안전망으로 남는다.
-- ─────────────────────────────────────────────────────────────

-- 참고도 재생 위치. 원본의 view_index 와 같은 축을 쓰되 분기 시작점 기준이다
-- (variation_view_index = n → 분기 n 번째 수까지 보고 있다).
alter table public.rooms add column variation_view_index int not null default 0;

-- ─────────────────────────────────────────────
-- 분기 쓰기는 RPC 로만. 절단이 끼어들 수 있게 된 이상 직접 INSERT 는 위험하다
-- ─────────────────────────────────────────────
drop policy "편집 가능자는 변화도 착수" on public.variation_ops;

-- ─────────────────────────────────────────────
-- play_variation_move : 참고도 착수 (+ 중간 착수 시 뒤 절단)
--
--   play_main_move 와 판박이다. 다른 점은 OCC 토큰이 view_index 가 아니라
--   variation_view_index 이고, 세션 id 가 맞아야 한다는 것뿐이다.
--
--   참고도는 휴발성이라 절단에 확인창을 두지 않는다 — 나가면 어차피 통째로 사라진다.
-- ─────────────────────────────────────────────
create or replace function public.play_variation_move(
  p_room_id        uuid,
  p_session_id     uuid,
  p_expected_index int,
  p_kind           text,
  p_payload        jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user_id   uuid := (select auth.uid());
  v_room      public.rooms%rowtype;
  v_seq       int;
  v_truncated int;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  if p_kind not in ('play', 'pass') then
    raise exception 'invalid_kind';
  end if;

  -- 방을 잠가 같은 방의 분기 착수들을 직렬화한다
  select * into v_room from public.rooms where id = p_room_id for update;

  if not found then
    raise exception 'room_not_found';
  end if;

  if not private.can_edit_board(p_room_id) then
    raise exception 'forbidden';
  end if;

  -- 내가 아는 세션이 아니다. 나간 뒤 늦게 도착한 착수를 막는다
  if v_room.variation_session_id is null or v_room.variation_session_id <> p_session_id then
    raise exception 'variation_closed';
  end if;

  -- OCC — 내가 보던 분기 위치가 방의 현재 위치와 다르면 그 사이에 누가 움직였다
  if v_room.variation_view_index <> p_expected_index then
    raise exception 'stale_variation_index';
  end if;

  -- 중간 착수 → 뒤 분기 절단. 마지막 수에서 두면 0건이다.
  delete from public.variation_ops
   where room_id = p_room_id and session_id = p_session_id and seq > p_expected_index;
  get diagnostics v_truncated = row_count;

  v_seq := p_expected_index + 1;

  insert into public.variation_ops (room_id, session_id, seq, actor_id, kind, payload)
  values (p_room_id, p_session_id, v_seq, v_user_id, p_kind, p_payload);

  update public.rooms set variation_view_index = v_seq where id = p_room_id;

  -- 절단 개수는 트리거가 알 수 없다. play_main_move 와 같은 이유로 여기서 한 번만 쏜다 —
  -- 절단과 착수가 별개 이벤트로 나가면 수신 순서를 보장할 수 없다.
  -- truncated 를 실어야 수신 측의 classifyArrival 이 board_ops 와 같은 규칙으로 판정한다.
  perform realtime.send(
    jsonb_build_object(
      'session_id', p_session_id,
      'seq',        v_seq,
      'actor_id',   v_user_id,
      'kind',       p_kind,
      'payload',    p_payload,
      'truncated',  v_truncated
    ),
    'variation_op', public.room_topic(p_room_id), true
  );

  return jsonb_build_object('seq', v_seq, 'truncated', v_truncated);
end; $$;

-- 트리거 broadcast 는 더 이상 쓰지 않는다 (위 RPC 가 절단 정보까지 실어 쏜다)
drop trigger variation_ops_broadcast on public.variation_ops;
drop function public.notify_variation_op();

-- ─────────────────────────────────────────────
-- 진입 · 이탈 · SGF 적재 시 분기 위치도 함께 되감는다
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

  -- 이전 세션이 정리되지 못하고 남았을 수 있다 (탭이 그냥 죽은 경우)
  delete from public.variation_ops where room_id = p_room_id;

  v_session := gen_random_uuid();

  update public.rooms
     set variation_session_id = v_session,
         variation_started_by = v_user_id,
         variation_view_index = 0
   where id = p_room_id;

  return v_session;
end; $$;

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
     set variation_session_id = null,
         variation_started_by = null,
         variation_view_index = 0
   where id = p_room_id;
end; $$;

-- ─────────────────────────────────────────────
-- 방 상태 broadcast 에 분기 위치를 싣는다.
--   참고도 수순 이동이 전원에게 퍼지는 경로가 바로 이것이다.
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
      'variation_started_by', new.variation_started_by,
      'variation_view_index', new.variation_view_index
    ),
    'room', public.room_topic(new.id), true
  );
  return null;
end; $$;

-- ─────────────────────────────────────────────
-- SGF 적재도 분기 위치를 되감는다. 원본이 통째로 갈리면 분기 위치는 의미가 없다.
-- ─────────────────────────────────────────────
create or replace function public.load_sgf_game(
  p_room_id    uuid,
  p_request_id uuid,
  p_ops        jsonb,
  p_meta       jsonb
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
         variation_started_by = null,
         variation_view_index = 0
   where id = p_room_id;

  -- 수순이 통째로 바뀌었다. op 단위 이어붙이기로는 따라올 수 없으니 전원 재동기화를 지시한다
  perform realtime.send(
    jsonb_build_object('total', v_total, 'actor_id', v_user_id),
    'board_reset', public.room_topic(p_room_id), true
  );

  return jsonb_build_object('total', v_total);
end; $$;

revoke execute on function public.play_variation_move(uuid, uuid, int, text, jsonb) from public, anon;
