-- ─────────────────────────────────────────────────────────────
-- API 역할(authenticated) 권한 명시
--
--   앞선 마이그레이션들은 예전 Supabase 프로젝트의 기본 권한 —
--   public 테이블 전권 + 함수 PUBLIC EXECUTE — 을 전제로 쓰였다.
--   새로 만든 프로젝트는 public 객체에 이 권한을 주지 않으므로(테이블은 TRUNCATE 등만,
--   함수는 PUBLIC EXECUTE 없음) 로그인해도 프로필조차 읽지 못한다 (42501).
--
--   여기서는 "그 역할이 이 객체에 손댈 수 있는가"만 연다. 어떤 행인지는 기존 RLS 가 정한다.
--   anon 에는 아무것도 주지 않는다 — 게스트도 익명 로그인이라 JWT role 은 authenticated 다.
--   이미 권한이 있는 프로젝트에 적용해도 무해하다 (GRANT 는 멱등).
-- ─────────────────────────────────────────────────────────────

-- ─────────────────────────────────────────────
-- 테이블 — 앱이 실제로 쓰는 동작만
-- ─────────────────────────────────────────────
grant select, update         on public.profiles             to authenticated;  -- 아바타 · 내 표시 이름 변경

-- INSERT 는 주지 않는다. 방 생성은 create_room RPC 로만 한다 —
-- 덕분에 게스트가 직접 INSERT 해 create_room 의 게스트 금지를 우회하던 경로도 닫힌다.
grant select, update, delete on public.rooms                to authenticated;  -- 잠금 · 착수 토글 · 재생 위치 · 방 삭제

-- UPDATE 는 주지 않는다. 앱이 쓰지 않고, 열어 두면 본인 role · color 를 직접 바꾸는 길이 된다
grant select, delete         on public.room_members         to authenticated;  -- 추방 (입장은 RPC 로만)
grant select                 on public.room_invites         to authenticated;  -- 방장의 초대 링크 조회
grant select                 on public.room_join_requests   to authenticated;  -- 대기 화면 폴링 (요청 · 처리는 RPC 로만)
grant select, insert, update on public.room_upload_requests to authenticated;  -- SGF 업로드 요청 · 거부
grant select                 on public.board_ops            to authenticated;  -- 쓰기는 play_main_move · load_sgf_game 로만
grant select                 on public.room_snapshots       to authenticated;
grant select                 on public.variation_ops        to authenticated;  -- 쓰기는 play_variation_move 로만

-- ─────────────────────────────────────────────
-- RPC
-- ─────────────────────────────────────────────
grant execute on function public.create_room(text, int)                              to authenticated;
grant execute on function public.join_room_by_invite(text)                           to authenticated;
grant execute on function public.approve_join_request(uuid)                          to authenticated;
grant execute on function public.reject_join_request(uuid)                           to authenticated;
grant execute on function public.transfer_room_ownership(uuid, uuid)                 to authenticated;
grant execute on function public.play_main_move(uuid, int, text, jsonb)              to authenticated;
grant execute on function public.record_room_snapshot(uuid, int, jsonb)              to authenticated;
grant execute on function public.enter_variation(uuid)                               to authenticated;
grant execute on function public.exit_variation(uuid)                                to authenticated;
grant execute on function public.play_variation_move(uuid, uuid, int, text, jsonb)   to authenticated;
grant execute on function public.load_sgf_game(uuid, uuid, jsonb, jsonb)             to authenticated;
grant execute on function public.touch_room_owner(uuid)                              to authenticated;
grant execute on function public.claim_room_ownership(uuid, uuid)                    to authenticated;
grant execute on function public.leave_room(uuid, uuid)                              to authenticated;

-- ─────────────────────────────────────────────
-- RLS 정책(테이블 · realtime.messages)이 부르는 private 헬퍼
--   정책 식은 조회하는 역할의 권한으로 평가되므로 EXECUTE 가 있어야 한다.
--   RPC 내부 전용 함수(pick_* 등)와 room_owner_heartbeats 테이블에는 주지 않는다.
-- ─────────────────────────────────────────────
grant usage on schema private to authenticated;

grant execute on function private.is_room_member(uuid)  to authenticated;
grant execute on function private.is_room_owner(uuid)   to authenticated;
grant execute on function private.can_edit_board(uuid)  to authenticated;
grant execute on function private.topic_room_id(text)   to authenticated;
grant execute on function private.is_guest()            to authenticated;
