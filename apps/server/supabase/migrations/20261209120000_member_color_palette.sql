-- ─────────────────────────────────────────────
-- 참가자 색 팔레트 교체
--   놓아보기에서 돌 테두리를 참가자 색으로 칠하므로, 흑 · 백돌과 나무 판 위에서 서로 또렷이 갈리는
--   색이어야 한다. 정원(5명)만큼 색상환에서 멀리 떨어진 5색을 들어온 순서대로 고정 배정한다.
--     1 pink-500 / 2 blue-500 / 3 green-500 / 4 purple-500 / 5 orange-500
--   - 첫 번째(방장)는 분홍
--   - 나무 판과 섞이는 노랑 · 호박색, 놓아보기 판 테두리(red-500)와 겹치는 빨강은 쓰지 않는다
--   배정 방식은 그대로다 — 방 안에서 안 쓰이는 가장 앞 번호. 정원이 5명이라 빈 색은 항상 남는다.
-- ─────────────────────────────────────────────
create or replace function private.pick_room_color(p_room_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  with palette(idx, hex) as (
    values (1, '#ec4899'), (2, '#3b82f6'), (3, '#22c55e'), (4, '#a855f7'), (5, '#f97316')
  ),
  used as (select color from public.room_members where room_id = p_room_id)
  select coalesce(
    (select hex from palette where hex not in (select color from used) order by idx limit 1),
    (select hex from palette order by random() limit 1)   -- 정원을 넘는 일은 없지만 안전망으로 순환 재사용
  );
$$;

-- 기존 방의 참가자도 들어온 순서(joined_at)대로 새 팔레트로 다시 칠한다
with palette(idx, hex) as (
  values (1, '#ec4899'), (2, '#3b82f6'), (3, '#22c55e'), (4, '#a855f7'), (5, '#f97316')
),
ordered as (
  select room_id, user_id,
         row_number() over (partition by room_id order by joined_at, user_id) as idx
    from public.room_members
)
update public.room_members m
   set color = p.hex
  from ordered o
  -- 정원을 넘는 방은 없지만, 있더라도 팔레트를 순환한다
  join palette p on p.idx = (o.idx - 1) % 5 + 1
 where m.room_id = o.room_id and m.user_id = o.user_id;
