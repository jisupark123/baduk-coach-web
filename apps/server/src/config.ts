/**
 * 환경변수 → 설정(순수 함수). 필수값이 없거나 형식이 틀리면 ConfigError 를 던지고, main.ts 가 메시지를 출력하고 종료한다.
 *
 * | 변수                       | 필수 | 기본값      | 설명                                                    |
 * | -------------------------- | ---- | ----------- | ------------------------------------------------------- |
 * | `HOST`                     |      | `127.0.0.1` | 바인딩 주소(TLS 는 앞단 Caddy 가 종단한다)              |
 * | `PORT`                     |      | `8080`      |                                                         |
 * | `SUPABASE_URL`             | ✓    |             | 예: `https://xxxx.supabase.co`                          |
 * | `SUPABASE_PUBLISHABLE_KEY` | ✓    |             | 웹이 브라우저에 내보내는 공개 키. secret 키를 넣지 않는다 |
 * | `ALLOWED_ORIGINS`          | ✓    |             | 쉼표 구분 origin 목록(경로·끝 슬래시 없이)               |
 * | `MAX_CONNECTIONS`          |      | `2000`      | 서버 전체 연결 상한(join 전 연결 포함)                   |
 * | `RECHECK_INTERVAL_MS`      |      | `60000`     | 연결마다 방 멤버 여부를 다시 확인하는 주기(±20% 지터)     |
 */

export class ConfigError extends Error {}

export interface Config {
  host: string;
  port: number;
  /** 끝 슬래시를 뗀 값 */
  supabaseUrl: string;
  supabasePublishableKey: string;
  allowedOrigins: ReadonlySet<string>;
  maxConnections: number;
  recheckIntervalMs: number;
}

const REQUIRED = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'ALLOWED_ORIGINS'] as const;

type Env = Record<string, string | undefined>;

function positiveInt(env: Env, name: string, fallback: number): number {
  const raw = env[name]?.trim();

  if (!raw) return fallback;

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value <= 0) throw new ConfigError(`${name} 는 양의 정수여야 합니다: ${raw}`);

  return value;
}

export function loadConfig(env: Env): Config {
  const missing = REQUIRED.filter((name) => !env[name]?.trim());

  if (missing.length > 0) throw new ConfigError(`필수 환경변수가 없습니다: ${missing.join(', ')}`);

  const supabaseUrl = env.SUPABASE_URL!.trim().replace(/\/+$/, '');

  if (!URL.canParse(supabaseUrl) || !/^https?:$/.test(new URL(supabaseUrl).protocol))
    throw new ConfigError(`SUPABASE_URL 이 http(s) URL 이 아닙니다: ${supabaseUrl}`);

  const allowedOrigins = new Set(
    env
      .ALLOWED_ORIGINS!.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );

  if (allowedOrigins.size === 0) throw new ConfigError('ALLOWED_ORIGINS 에 origin 이 하나도 없습니다.');

  // 브라우저의 Origin 헤더는 `scheme://host[:port]` 형태라 경로·끝 슬래시가 붙은 값은 영영 맞지 않는다 — 시작할 때 알린다
  for (const origin of allowedOrigins) {
    if (!URL.canParse(origin) || new URL(origin).origin !== origin)
      throw new ConfigError(`ALLOWED_ORIGINS 의 값이 origin 형식(scheme://host[:port])이 아닙니다: ${origin}`);
  }

  const port = positiveInt(env, 'PORT', 8080);

  if (port > 65535) throw new ConfigError(`PORT 가 범위를 벗어났습니다: ${port}`);

  return {
    host: env.HOST?.trim() || '127.0.0.1',
    port,
    supabaseUrl,
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY!.trim(),
    allowedOrigins,
    maxConnections: positiveInt(env, 'MAX_CONNECTIONS', 2000),
    recheckIntervalMs: positiveInt(env, 'RECHECK_INTERVAL_MS', 60_000),
  };
}
