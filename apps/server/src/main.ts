/**
 * 커서 릴레이 서버 진입점 — 환경변수를 읽고(config.ts) 서버를 띄운 뒤 SIGTERM·SIGINT 에 맞춰 종료한다.
 * 빌드하면 dist/server.mjs 단일 파일이 되고, VM 에서는 `node /opt/next-hansu-relay/server.mjs`로만 돈다(npm install 없음).
 */
import { BUILD_VERSION } from '@/build-info';
import { ConfigError, loadConfig, type Config } from '@/config';
import { consoleLogger as log } from '@/log';
import { createRelay } from '@/relay';
import { createSupabaseGateway } from '@/supabase';

let config: Config;

try {
  config = loadConfig(process.env);
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;

  log.error('config', { detail: error.message });
  process.exit(1);
}

const relay = createRelay({
  config,
  gateway: createSupabaseGateway({ supabaseUrl: config.supabaseUrl, publishableKey: config.supabasePublishableKey }),
  version: BUILD_VERSION,
  logger: log,
});

try {
  const address = await relay.listen();

  log.info('listening', {
    host: address.address,
    port: address.port,
    version: BUILD_VERSION,
    node: process.version,
    origins: [...config.allowedOrigins].join(','),
    supabase: config.supabaseUrl,
  });
} catch (error) {
  log.error('listen', { detail: error instanceof Error ? error.message : String(error) });
  process.exit(1);
}

let stopping = false;

function stop(signal: NodeJS.Signals): void {
  // 두 번째 신호는 정리가 멈춘 경우다 — 바로 끝낸다
  if (stopping) process.exit(1);

  stopping = true;
  log.info('shutdown', { signal, ...relay.stats() });
  relay.shutdown().then(
    () => process.exit(0),
    (error: unknown) => {
      log.error('shutdown', { detail: error instanceof Error ? error.message : String(error) });
      process.exit(1);
    },
  );
}

process.on('SIGTERM', stop);
process.on('SIGINT', stop);
