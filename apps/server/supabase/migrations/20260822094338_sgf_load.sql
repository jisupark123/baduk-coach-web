-- ─────────────────────────────────────────────────────────────
-- SGF 업로드 승인 → 메인 수순 적재
--
--   승인만 하고 board_ops 를 채우지 않으면 "허용했는데 판이 그대로"가 된다.
--   승인 · 이전 수순 폐기 · 새 수순 적재 · 방 상태 초기화를 한 트랜잭션으로 묶는다.
--
--   SGF 파싱은 방장 브라우저에서 한다 (@dodagames/go 는 React UI 를 함께 내보내
--   서버 그래프에 들일 수 없다). 여기로는 이미 펼쳐진 op 배열이 들어온다.
-- ─────────────────────────────────────────────────────────────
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

  insert into public.board_ops (room_id, seq, actor_id, kind, payload)
  select p_room_id, t.ord, v_user_id, t.op ->> 'kind', t.op -> 'payload'
    from jsonb_array_elements(p_ops) with ordinality as t(op, ord);

  get diagnostics v_total = row_count;

  -- 불러온 기보는 재생이 기본이다 — 착수 토글을 끄고 첫 수로 되감는다
  update public.rooms
     set sgf_meta = p_meta, edit_mode = false, view_index = 0
   where id = p_room_id;

  -- 수순이 통째로 바뀌었다. op 단위 이어붙이기로는 따라올 수 없으니 전원 재동기화를 지시한다
  perform realtime.send(
    jsonb_build_object('total', v_total, 'actor_id', v_user_id),
    'board_reset', public.room_topic(p_room_id), true
  );

  return jsonb_build_object('total', v_total);
end; $$;

revoke execute on function public.load_sgf_game(uuid, uuid, jsonb, jsonb) from public, anon;
