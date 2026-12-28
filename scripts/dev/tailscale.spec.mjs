/**
 * tailscale.mjs 의 주소 규칙 단위 테스트(Tailscale 을 부르지 않는다). 레포 루트의 `pnpm test:scripts`로 돈다.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { certHint, hostFromStatus, tailscalePorts, tailscaleUrls } from './tailscale.mjs';
import { MAX_SLOT, portsForSlot } from './worktree-info.mjs';

const contexts = Array.from({ length: MAX_SLOT + 1 }, (_, slot) => ({ isMain: slot === 0, ports: portsForSlot(slot) }));

describe('tailscalePorts', () => {
  it('모든 체크아웃의 포트가 유효하고 서로·로컬 포트와 겹치지 않는다', () => {
    const opened = contexts.flatMap((ctx) => Object.values(tailscalePorts(ctx)));
    const local = new Set(contexts.flatMap((ctx) => Object.values(ctx.ports)));

    assert.equal(new Set(opened).size, opened.length);
    assert.ok(opened.every((port) => port > 0 && port <= 65_535 && !local.has(port)));
  });
});

describe('tailscaleUrls', () => {
  it('웹 주소는 브라우저의 Origin 과 같은 형식이다', () => {
    for (const ctx of contexts) {
      const { webOrigin } = tailscaleUrls(ctx, 'mac.example.ts.net');

      assert.equal(new URL(webOrigin).origin, webOrigin);
    }
  });

  it('메인의 웹은 포트 없이, API·릴레이는 TLS 주소로 연다', () => {
    assert.deepEqual(tailscaleUrls(contexts[0], 'mac.example.ts.net'), {
      webOrigin: 'https://mac.example.ts.net',
      apiUrl: 'https://mac.example.ts.net:65321',
      relayUrl: 'wss://mac.example.ts.net:13101/cursor',
    });
  });
});

describe('certHint', () => {
  it('발급 제한·권한 없음·그 밖의 오류를 다르게 안내한다', () => {
    const hints = ['429 Too Many Requests', 'Access denied: cert access denied', 'connection refused'].map(certHint);

    assert.equal(new Set(hints).size, hints.length);
    assert.match(hints[1], /--operator/);
  });
});

describe('hostFromStatus', () => {
  it('DNS 이름의 끝 점을 뗀다', () => {
    assert.equal(hostFromStatus({ BackendState: 'Running', Self: { DNSName: 'mac.example.ts.net.' } }), 'mac.example.ts.net');
  });

  it('연결되어 있지 않거나 이름이 없으면 null', () => {
    assert.equal(hostFromStatus({ BackendState: 'Stopped', Self: { DNSName: 'mac.example.ts.net.' } }), null);
    assert.equal(hostFromStatus({ BackendState: 'Running', Self: { DNSName: '' } }), null);
    assert.equal(hostFromStatus(null), null);
  });
});
