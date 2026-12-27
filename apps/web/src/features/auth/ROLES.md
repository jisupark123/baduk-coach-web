# 회원 역할

한 사람이 여러 역할을 가질 수 있다. 지금 있는 역할은 둘이다.

| 역할    | 누구에게                             | 할 수 있는 일                                                                                        |
| ------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `user`  | 로그인한 모두. DB 에 저장하지 않는다 | 회원 기능                                                                                            |
| `admin` | `public.user_roles`에 행이 있는 회원 | 홈 상단의 "관리" 버튼, `/admin`(복기방 목록·삭제, 상담 신청 확인·삭제, 기보 리포트 만들기·공개·삭제) |

방 안의 역할(방장, `editor`, `viewer`)은 이것과 별개다.

## 관리자 등록

화면이나 API 로는 역할을 줄 수 없고 SQL 로만 준다. 그 계정으로 한 번 로그인한 뒤에 실행한다.

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = '<이메일>'
on conflict do nothing;
```

뺄 때는 그 행을 지운다. 다음 요청부터 바로 반영된다.

로컬에서는 `/auth/qa-login?as=admin`으로 한 번 로그인한 뒤 `qa-admin@next-hansu.test`를 등록한다. e2e 를 돌리면 저절로 등록된다.

## 권한을 막는 곳

- **DB 가 막는다.** RLS 정책과 관리자용 함수가 `private.has_role('admin')`으로 판정한다.
- **웹은 화면을 가릴 뿐이다.** 역할은 [useMyAccount.ts](./useMyAccount.ts)로 읽는다. 관리자가 아니면 버튼을 감추고, `/admin`은 [AdminGate.tsx](../../app/admin/_components/AdminGate.tsx)가 없는 페이지로 안내한다. 화면 파일은 누구나 받을 수 있으므로 비밀값이나 데이터를 코드에 넣지 않는다.
- 관리자도 멤버가 아닌 복기방에는 들어갈 수 없다. 목록과 삭제만 `admin_list_rooms`·`admin_delete_room` 함수로 연다.

## 역할을 더할 때

1. 새 마이그레이션에서 `alter type public.app_role add value '<역할>'`을 실행한다. 새 값은 같은 트랜잭션에서 쓸 수 없으므로, 그 값을 쓰는 정책은 다음 마이그레이션에 둔다.
2. 그 역할에 열어 줄 정책과 함수에 `private.has_role('<역할>')`을 더한다.
3. `database.types.ts`의 `app_role`을 맞추고, 화면에서 `useMyAccount`의 `roles`를 본다. `/admin`의 일부만 열 때는 `AdminGate.tsx`와 메뉴(`AdminNav.tsx`)도 역할별로 나눈다.
