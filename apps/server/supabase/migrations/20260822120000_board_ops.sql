-- ─────────────────────────────────────────────────────────────
-- M4 — 메인 수순 (board_ops) · 재생 위치 · 착수 토글 · 스냅샷
-- ─────────────────────────────────────────────────────────────

-- ─────────────────────────────────────────────
-- board_ops : 메인 수순. (room_id, seq) 가 시퀀서다.
--   seq 는 1 부터 시작하고 rooms.view_index 와 같은 축을 쓴다
--   (view_index = n → n 번째 수까지 보고 있다).
--
--   직접 INSERT / DELETE 정책은 두지 않는다. 절단과 착수가 반드시
--   한 트랜잭션이어야 하므로 쓰기 경로를 play_main_move RPC 로 좁힌다.
-- ─────────────────────────────────────────────
create table public.board_ops (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  seq        int  not null check (seq > 0),
  actor_id   uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('play', 'pass')),
  payload    jsonb not null,                 -- play: { y, x, stone } · pass: { stone }
  created_at timestamptz not null default now(),
  primary key (room_id, seq)
);

-- ─────────────────────────────────────────────
-- room_snapshots : N수마다의 반상 캐시. 순수 성능용이라 전부 지워도 복원된다.
--   절단이 일어나면 잘린 구간 이후 스냅샷은 무효가 되므로 함께 지운다.
-- ─────────────────────────────────────────────
create table public.room_snapshots (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  seq        int  not null check (seq >= 0),
  board      jsonb not null,                 -- Board.toJSON()
  created_at timestamptz not null default now(),
  primary key (room_id, seq)
);

-- ─────────────────────────────────────────────
-- edit_mode 는 방장만 바꾼다
--   rooms UPDATE 정책은 "편집 가능자"에게 열려 있어 컬럼 단위 통제가 안 된다.
--   RLS 로는 표현할 수 없으므로 BEFORE UPDATE 트리거로 막는다.
-- ─────────────────────────────────────────────
create or replace function public.guard_room_columns()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.edit_mode is distinct from old.edit_mode
     and old.owner_id <> (select auth.uid()) then
    raise exception 'forbidden_edit_mode';
  end if;

  return new;
end; $$;

create trigger rooms_guard_columns before update on public.rooms
  for each row execute function public.guard_room_columns();

-- ─────────────────────────────────────────────
-- play_main_move : 메인 수순 착수 (+ 중간 착수 시 뒤 절단)
--
--   절단 DELETE 와 착수 INSERT 가 따로 나가면 그 사이에 남의 착수가 끼어들어
--   수순이 뒤섞인다. 둘을 한 트랜잭션에 묶고 view_index 를 OCC 토큰으로 쓴다.
--
--   반환: { seq, truncated } — truncated 는 잘려나간 수의 개수
-- ─────────────────────────────────────────────
create or replace function public.play_main_move(
  p_room_id        uuid,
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

  -- 방을 잠가 같은 방의 착수들을 직렬화한다
  select * into v_room from public.rooms where id = p_room_id for update;

  if not found then
    raise exception 'room_not_found';
  end if;

  -- 권한 — 역할 · 잠금 (RLS 와 같은 판정)
  if not private.can_edit_board(p_room_id) then
    raise exception 'forbidden';
  end if;

  -- 착수 토글이 꺼져 있으면 메인 수순에 쓸 수 없다. 판 클릭은 redo 로만 간다.
  if not v_room.edit_mode then
    raise exception 'edit_mode_off';
  end if;

  -- 변화도 모드에서는 분기 쪽으로 가야 한다 (M5)
  if v_room.variation_session_id is not null then
    raise exception 'variation_active';
  end if;

  -- OCC — 내가 보던 위치가 방의 현재 위치와 다르면 그 사이에 누가 움직였다
  if v_room.view_index <> p_expected_index then
    raise exception 'stale_index';
  end if;

  -- 중간 착수 → 뒤 수순 절단. 마지막 수에서 두면 0건이다.
  delete from public.board_ops
   where room_id = p_room_id and seq > p_expected_index;
  get diagnostics v_truncated = row_count;

  -- 잘린 구간 이후의 스냅샷은 더 이상 그 수순을 가리키지 않는다
  if v_truncated > 0 then
    delete from public.room_snapshots
     where room_id = p_room_id and seq > p_expected_index;
  end if;

  v_seq := p_expected_index + 1;

  insert into public.board_ops (room_id, seq, actor_id, kind, payload)
  values (p_room_id, v_seq, v_user_id, p_kind, p_payload);

  update public.rooms set view_index = v_seq where id = p_room_id;

  -- 수순 이벤트는 트리거가 아니라 여기서 한 번만 쏜다.
  -- 절단과 착수가 별개 이벤트로 나가면 수신 순서를 보장할 수 없다.
  perform realtime.send(
    jsonb_build_object(
      'seq',       v_seq,
      'actor_id',  v_user_id,
      'kind',      p_kind,
      'payload',   p_payload,
      'truncated', v_truncated
    ),
    'op', public.room_topic(p_room_id), true
  );

  return jsonb_build_object('seq', v_seq, 'truncated', v_truncated);
end; $$;

-- ─────────────────────────────────────────────
-- 스냅샷 기록 : 50수 주기. 멱등이라 여러 명이 동시에 불러도 안전하다.
-- ─────────────────────────────────────────────
create or replace function public.record_room_snapshot(
  p_room_id uuid,
  p_seq     int,
  p_board   jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_room_member(p_room_id) then
    raise exception 'forbidden';
  end if;

  -- 그 seq 의 수가 실제로 존재해야 한다. 절단된 뒤 늦게 도착한 요청을 막는다.
  if not exists (
    select 1 from public.board_ops where room_id = p_room_id and seq = p_seq
  ) then
    return;
  end if;

  insert into public.room_snapshots (room_id, seq, board)
  values (p_room_id, p_seq, p_board)
  on conflict (room_id, seq) do nothing;
end; $$;

-- ─────────────────────────────────────────────
-- RLS
--   읽기만 열고 쓰기는 RPC 로만. board_ops 의 append-only 성질을
--   "절단은 play_main_move 안에서만" 으로 좁혀 지킨다.
-- ─────────────────────────────────────────────
alter table public.board_ops      enable row level security;
alter table public.room_snapshots enable row level security;

create policy "멤버는 수순 조회" on public.board_ops
  for select to authenticated
  using ( private.is_room_member(room_id) );

create policy "멤버는 스냅샷 조회" on public.room_snapshots
  for select to authenticated
  using ( private.is_room_member(room_id) );

-- ─────────────────────────────────────────────
-- 실행 권한 — 트리거 전용 함수는 REST 로 노출하지 않는다
-- ─────────────────────────────────────────────
revoke execute on function public.guard_room_columns() from public, anon, authenticated;
revoke execute on function public.play_main_move(uuid, int, text, jsonb) from public, anon;
revoke execute on function public.record_room_snapshot(uuid, int, jsonb) from public, anon;
