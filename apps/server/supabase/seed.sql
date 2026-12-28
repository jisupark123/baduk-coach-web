-- 로컬 스택 전용 초기 데이터. DB 를 새로 만들 때(첫 `pnpm db:start`, `pnpm db:reset`)만 마이그레이션 뒤에 실행된다.
-- 비밀번호가 공개된 관리자 계정을 만들므로 운영 DB 에는 절대 실행하지 않는다(`pnpm db:migrate:prod`는 seed 를 넣지 않는다).

-- QA 관리자(`/auth/qa-login?as=admin`). 이메일·닉네임·비밀번호는 apps/web/src/features/auth/qa-login.ts 와 같아야 한다.
-- 토큰 컬럼은 GoTrue 가 null 을 읽지 못해 빈 문자열로 둔다
with new_user as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  )
  select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
         'qa-admin@next-hansu.test', extensions.crypt('next-hansu-qa-login', extensions.gen_salt('bf')), now(),
         '{"provider": "email", "providers": ["email"]}', '{"name": "QA admin"}', now(), now(),
         '', '', '', ''
   where not exists (select 1 from auth.users where email = 'qa-admin@next-hansu.test')
  returning id, email
)
insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id::text, id, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
  from new_user;

insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'qa-admin@next-hansu.test'
on conflict do nothing;
