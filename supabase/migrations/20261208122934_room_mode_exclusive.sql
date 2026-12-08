-- ─────────────────────────────────────────────────────────────
-- 보기 전용과 놓아보기는 동시에 켤 수 없다
--
--   보기 전용 = rooms.edit_mode 가 꺼진 상태, 놓아보기 = rooms.variation_session_id 가 있는 상태.
--   화면에서는 서로를 막지만, 방장이 보기 전용을 켜는 순간 다른 참가자가 놓아보기를 누르면
--   둘 다 켜진 방이 생긴다. 진입 RPC · 토글 쓰기마다 검사를 흩어 두는 대신 행 제약 하나로 막는다.
--
--   위반 시 클라이언트는 제약 이름(rooms_mode_exclusive)으로 사유를 알아본다.
--   SGF 적재는 edit_mode = false 와 variation_session_id = null 을 한 UPDATE 로 쓰므로 걸리지 않는다.
-- ─────────────────────────────────────────────────────────────

-- 이미 둘 다 켜진 방이 있으면 제약을 걸 수 없다. 진행 중인 분기는 살리고 보기 전용을 푼다
update public.rooms
   set edit_mode = true
 where not edit_mode
   and variation_session_id is not null;

alter table public.rooms
  add constraint rooms_mode_exclusive check (edit_mode or variation_session_id is null);
