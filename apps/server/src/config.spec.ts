import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '@/config';

const REQUIRED = {
  SUPABASE_URL: 'https://example.supabase.co/',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
  ALLOWED_ORIGINS: 'https://a.example.com, http://localhost:3100',
};

describe('loadConfig', () => {
  it('필수값만 있으면 기본값을 채운다', () => {
    const config = loadConfig(REQUIRED);

    expect(config).toMatchObject({
      host: '127.0.0.1',
      port: 8080,
      supabaseUrl: 'https://example.supabase.co',
      supabasePublishableKey: 'sb_publishable_x',
      maxConnections: 2000,
      recheckIntervalMs: 60_000,
    });
    expect([...config.allowedOrigins]).toEqual(['https://a.example.com', 'http://localhost:3100']);
  });

  it('선택값을 읽는다', () => {
    expect(
      loadConfig({ ...REQUIRED, HOST: '0.0.0.0', PORT: '9000', MAX_CONNECTIONS: '10', RECHECK_INTERVAL_MS: '500' }),
    ).toMatchObject({ host: '0.0.0.0', port: 9000, maxConnections: 10, recheckIntervalMs: 500 });
  });

  it('필수값이 없으면 빠진 이름을 모두 알린다', () => {
    expect(() => loadConfig({ SUPABASE_URL: ' ' })).toThrow(
      new ConfigError('필수 환경변수가 없습니다: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, ALLOWED_ORIGINS'),
    );
  });

  it('형식이 틀리면 거부한다', () => {
    expect(() => loadConfig({ ...REQUIRED, SUPABASE_URL: 'example.supabase.co' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...REQUIRED, PORT: 'abc' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...REQUIRED, PORT: '70000' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...REQUIRED, MAX_CONNECTIONS: '0' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...REQUIRED, ALLOWED_ORIGINS: ' , ' })).toThrow(ConfigError);
    // 끝 슬래시·경로가 붙은 origin 은 Origin 헤더와 영영 맞지 않는다
    expect(() => loadConfig({ ...REQUIRED, ALLOWED_ORIGINS: 'https://a.example.com/' })).toThrow(ConfigError);
  });
});
