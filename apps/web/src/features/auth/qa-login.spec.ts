import { describe, expect, it } from 'vitest';

import { isQaLoginEnabled, qaAccount } from '@/features/auth/qa-login';

describe('isQaLoginEnabled', () => {
  it('QA_LOGIN=1 이고 Supabase 가 로컬이면 연다', () => {
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321' })).toBe(true);
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:30011' })).toBe(true);
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'https://mac.example.ts.net:65321' })).toBe(
      true,
    );
  });

  it('QA_LOGIN 이 1 이 아니면 닫는다', () => {
    expect(isQaLoginEnabled({ NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321' })).toBe(false);
    expect(isQaLoginEnabled({ QA_LOGIN: 'true', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321' })).toBe(false);
    expect(isQaLoginEnabled({ QA_LOGIN: '0', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321' })).toBe(false);
  });

  it('Supabase 가 로컬이 아니면 QA_LOGIN=1 이어도 닫는다', () => {
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'https://abcd.supabase.co' })).toBe(false);
    // 호스트 앞부분만 같은 주소에 속지 않는다
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'https://127.0.0.1.example.com' })).toBe(false);
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'https://localhost.example.com' })).toBe(false);
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'https://mac.ts.net.example.com' })).toBe(false);
  });

  it('Supabase URL 이 없거나 잘못됐으면 닫는다', () => {
    expect(isQaLoginEnabled({ QA_LOGIN: '1' })).toBe(false);
    expect(isQaLoginEnabled({ QA_LOGIN: '1', NEXT_PUBLIC_SUPABASE_URL: 'not a url' })).toBe(false);
  });
});

describe('qaAccount', () => {
  it('비우면 기본 계정(owner)', () => {
    expect(qaAccount(null)).toEqual({ name: 'owner', email: 'qa-owner@next-hansu.test', nickname: 'QA owner' });
    expect(qaAccount('')).toEqual({ name: 'owner', email: 'qa-owner@next-hansu.test', nickname: 'QA owner' });
  });

  it('소문자·숫자·하이픈 이름으로 계정을 만든다', () => {
    expect(qaAccount('member-2')).toEqual({
      name: 'member-2',
      email: 'qa-member-2@next-hansu.test',
      nickname: 'QA member-2',
    });
  });

  it('규칙에 맞지 않는 이름은 거부한다', () => {
    expect(qaAccount('Owner')).toBeNull();
    expect(qaAccount('a b')).toBeNull();
    expect(qaAccount('a@b')).toBeNull();
    expect(qaAccount('../x')).toBeNull();
    expect(qaAccount('a'.repeat(33))).toBeNull();
  });
});
