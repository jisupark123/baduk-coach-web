import { test as base, type Browser, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { OWNER, qaLogin } from './auth';
import { RelayControl } from './relay';
import { approveFirstJoinRequest, copyInviteUrl, createRoom, expectInRoom, expectJoinWaiting, type Room } from './room';

/** 방장 세션(쿠키) 파일. 실행 결과물과 함께 gitignore 된다. Playwright 는 이 레포("type" 없음)의 TS 를 CommonJS 로 돌려 `import.meta`를 못 쓴다 */
const OWNER_STATE = resolve(__dirname, '../.results/.auth/owner.json');

/** 아무 세션도 없는 브라우저 상태 — 기본 `storageState`(방장)를 물려받지 않게 명시한다 */
const EMPTY_STATE = { cookies: [], origins: [] };

/** 세션 없이 시작하는 새 브라우저 컨텍스트 */
function newEmptyContext(browser: Browser, baseURL: string | undefined) {
  return browser.newContext({ ...(baseURL && { baseURL }), storageState: EMPTY_STATE });
}

interface WorkerFixtures {
  /** 워커가 이어 쓰는 방장 세션 파일 — QA 로그인은 워커당 한 번만 한다(로그인 리밋, docs/QA.md §5) */
  ownerState: string;
}

interface TestFixtures {
  /** 방장(`page`)이 새로 만든 복기실. 테스트는 그 방 화면이 열린 상태에서 시작한다 */
  room: Room;
  /** 로그인하지 않은 새 브라우저 컨텍스트의 페이지. 테스트가 끝나면 닫힌다 */
  newVisitor: () => Promise<Page>;
  /** QA 계정(`as=<name>`)을 초대 링크로 들여보내 방장이 승인한 참가자 페이지 */
  admitMember: (name?: string) => Promise<Page>;
  /** 이 체크아웃의 `pnpm dev`가 띄운 커서 릴레이를 죽이거나 멈춘다. 테스트가 끝나면(실패해도) 릴레이를 다시 살려 둔다 */
  relay: RelayControl;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  ownerState: [
    async ({ browser }, use, workerInfo) => {
      const { baseURL } = workerInfo.project.use;
      const context = await newEmptyContext(browser, baseURL);
      const page = await context.newPage();

      await qaLogin(page, OWNER);
      mkdirSync(dirname(OWNER_STATE), { recursive: true });
      await context.storageState({ path: OWNER_STATE });
      await context.close();
      await use(OWNER_STATE);
    },
    { scope: 'worker' },
  ],

  // 기본 `page`는 방장이다
  storageState: async ({ ownerState }, use) => {
    await use(ownerState);
  },

  room: async ({ page }, use) => {
    await use(await createRoom(page));
  },

  newVisitor: async ({ browser, baseURL }, use) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];

    await use(async () => {
      const context = await newEmptyContext(browser, baseURL);

      contexts.push(context);

      return context.newPage();
    });

    await Promise.all(contexts.map((context) => context.close()));
  },

  admitMember: async ({ page, room, newVisitor }, use) => {
    await use(async (name = 'member') => {
      const inviteUrl = await copyInviteUrl(page);
      const member = await newVisitor();

      // 로그인한 회원은 초대 페이지를 열자마자 입장 요청이 나간다
      const { pathname, search } = new URL(inviteUrl);

      await qaLogin(member, name, `${pathname}${search}`);
      await expectJoinWaiting(member);
      await approveFirstJoinRequest(page);
      await expectInRoom(member, room);

      return member;
    });
  },

  // 다른 테스트가 받는 피해가 없게 테스트 뒤에는 무엇을 했든 릴레이를 응답하는 상태로 되돌린다
  relay: async ({}, use) => {
    const control = await RelayControl.attach();

    try {
      await use(control);
    } finally {
      await control.restore();
    }
  },
});

export { expect };
