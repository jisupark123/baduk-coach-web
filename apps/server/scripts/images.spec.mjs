/**
 * images.mjs 의 판정 함수 단위 테스트(docker 를 부르지 않는다). apps/server 의 `pnpm test`로 돈다.
 * 최우선 제약: 다른 Supabase 프로젝트와 함께 쓰는 이미지는 어떤 경우에도 삭제 대상이 되지 않는다.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  formatBytes,
  isProjectStack,
  missingImages,
  nextOwned,
  normalizeImages,
  parseLedger,
  planRemoval,
  serializeLedger,
} from './images.mjs';

const PG_OURS = 'public.ecr.aws/supabase/postgres:17.12.0.002';
const PG_DODA = 'public.ecr.aws/supabase/postgres:17.6.1.165';
const KONG = 'public.ecr.aws/supabase/kong:2.8.1';
const STUDIO = 'public.ecr.aws/supabase/studio:2026.08.17-sha-0c1da8f';

const container = (name, image, project, running = true, imageId = undefined) => ({
  name,
  image,
  project,
  running,
  imageId,
});

describe('normalizeImages', () => {
  it('repo:tag 만 남기고 중복 제거·정렬한다', () => {
    assert.deepEqual(normalizeImages([KONG, PG_OURS, KONG, '', '<none>:<none>', 'sha256:abc', '5922bde07147', 'postgres']), [
      KONG,
      PG_OURS,
    ]);
  });

  it('레지스트리 포트를 태그로 오인하지 않는다', () => {
    assert.deepEqual(normalizeImages(['localhost:5000/foo', 'localhost:5000/foo:1']), ['localhost:5000/foo:1']);
  });

  it('배열이 아니면 빈 배열', () => {
    assert.deepEqual(normalizeImages(undefined), []);
    assert.deepEqual(normalizeImages('x:1'), []);
  });
});

describe('parseLedger', () => {
  it('없거나 깨졌으면 빈 장부(안전한 쪽으로 실패)', () => {
    const empty = { required: [], owned: [] };

    assert.deepEqual(parseLedger(null), empty);
    assert.deepEqual(parseLedger('{oops'), empty);
    assert.deepEqual(parseLedger('[]'), empty);
    assert.deepEqual(parseLedger('null'), empty);
    assert.deepEqual(parseLedger('{"required": "x:1", "owned": 3}'), empty);
  });

  it('정상 장부를 정규화해 읽고, 직렬화와 왕복한다', () => {
    const ledger = parseLedger(JSON.stringify({ required: [PG_OURS, KONG, KONG], owned: [PG_OURS, 7] }));

    assert.deepEqual(ledger, { required: [KONG, PG_OURS], owned: [PG_OURS] });
    assert.deepEqual(parseLedger(serializeLedger(ledger)), ledger);
  });
});

describe('missingImages', () => {
  it('required 중 로컬에 없는 것만', () => {
    assert.deepEqual(missingImages([PG_OURS, KONG, STUDIO], [KONG]), [PG_OURS, STUDIO]);
    assert.deepEqual(missingImages([KONG], [KONG, PG_DODA]), []);
    assert.deepEqual(missingImages([], [KONG]), []);
  });
});

describe('nextOwned', () => {
  it('받기 전에 없었고 받은 뒤 있으며 required 에 든 이미지만 더한다', () => {
    assert.deepEqual(
      nextOwned({ owned: [], before: [KONG], after: [KONG, PG_OURS, STUDIO], required: [KONG, PG_OURS] }),
      [PG_OURS],
    );
  });

  it('받기 전부터 있던 이미지는 절대 더하지 않는다(다른 프로젝트 것일 수 있다)', () => {
    assert.deepEqual(nextOwned({ owned: [], before: [KONG, PG_OURS], after: [KONG, PG_OURS], required: [KONG, PG_OURS] }), []);
  });

  it('받지 못한 이미지는 더하지 않는다', () => {
    assert.deepEqual(nextOwned({ owned: [], before: [], after: [KONG], required: [KONG, PG_OURS] }), [KONG]);
  });

  it('기존 owned 는(지워져 로컬에 없어도) 남긴다', () => {
    assert.deepEqual(nextOwned({ owned: [STUDIO], before: [], after: [PG_OURS], required: [PG_OURS] }), [
      PG_OURS,
      STUDIO,
    ]);
  });
});

describe('isProjectStack', () => {
  it('메인·worktree 스택만 이 프로젝트 것이다', () => {
    assert.equal(isProjectStack('baduk-coach-web'), true);
    assert.equal(isProjectStack('baduk-coach-web-wt-feat_x'), true);
    assert.equal(isProjectStack('doda-server'), false);
    assert.equal(isProjectStack('baduk-coach-web2'), false);
    assert.equal(isProjectStack(''), false);
    assert.equal(isProjectStack(undefined), false);
  });
});

describe('planRemoval', () => {
  const doda = [
    container('supabase_db_doda-server', PG_DODA, 'doda-server'),
    container('supabase_kong_doda-server', KONG, 'doda-server'),
  ];
  const dodaVolumes = [{ name: 'supabase_db_doda-server', project: 'doda-server' }];

  it('정상: owned ∩ local 중 다른 컨테이너가 쓰지 않는 것만 대상', () => {
    const plan = planRemoval({
      owned: [PG_OURS, STUDIO, KONG],
      local: [PG_OURS, KONG, PG_DODA],
      containers: doda,
      volumes: dodaVolumes,
    });

    assert.equal(plan.blocked, null);
    assert.deepEqual(plan.targets, [PG_OURS]);
    assert.deepEqual(plan.skipped, [{ image: KONG, users: ['supabase_kong_doda-server'] }]);
  });

  it('owned 에 없는 이미지는 어떤 옵션으로도 대상이 아니다', () => {
    const plan = planRemoval({
      owned: [],
      local: [PG_OURS, KONG, PG_DODA],
      containers: [],
      volumes: [],
      skipSharedCheck: true,
    });

    assert.deepEqual(plan.targets, []);
  });

  it('이 프로젝트의 스택 컨테이너(멈춘 것·worktree 포함)가 있으면 막는다', () => {
    const plan = planRemoval({
      owned: [PG_OURS],
      local: [PG_OURS],
      containers: [
        ...doda,
        container('supabase_db_baduk-coach-web-wt-a', PG_OURS, 'baduk-coach-web-wt-a', false),
        container('supabase_kong_baduk-coach-web', KONG, 'baduk-coach-web', false),
      ],
      volumes: dodaVolumes,
      skipSharedCheck: true,
    });

    assert.equal(plan.blocked.kind, 'own-stack');
    assert.deepEqual(
      plan.blocked.stacks.map((s) => [s.project, s.running]),
      [
        ['baduk-coach-web', false],
        ['baduk-coach-web-wt-a', false],
      ],
    );
  });

  it('멈춘 다른 컨테이너가 쓰는 이미지도 건너뛴다', () => {
    const plan = planRemoval({
      owned: [PG_OURS],
      local: [PG_OURS],
      containers: [...doda, container('random', PG_OURS, '', false)],
      volumes: dodaVolumes,
    });

    assert.deepEqual(plan.targets, []);
    assert.deepEqual(plan.skipped, [{ image: PG_OURS, users: ['random'] }]);
  });

  it('태그가 달라도 이미지 ID 가 같으면 쓰는 것으로 본다', () => {
    const plan = planRemoval({
      owned: [PG_OURS],
      local: [PG_OURS],
      localIds: { [PG_OURS]: 'sha256:aaa' },
      containers: [...doda, container('other', 'sha256:aaa', '', true, 'sha256:aaa')],
      volumes: dodaVolumes,
    });

    assert.deepEqual(plan.targets, []);
    assert.deepEqual(plan.skipped, [{ image: PG_OURS, users: ['other'] }]);
  });

  it('다른 Supabase 프로젝트의 흔적만 있고 떠 있는 컨테이너가 없으면 막는다', () => {
    const plan = planRemoval({
      owned: [PG_OURS],
      local: [PG_OURS],
      containers: doda,
      volumes: [...dodaVolumes, { name: 'supabase_db_old-project', project: 'old-project' }, { name: 'anon', project: '' }],
    });

    assert.equal(plan.blocked.kind, 'unverifiable-project');
    assert.deepEqual(plan.blocked.projects, ['old-project']);
  });

  it('DB 볼륨 없이 edge_runtime 캐시 볼륨만 남은 프로젝트는 흔적으로 세지 않는다', () => {
    const plan = planRemoval({
      owned: [PG_OURS],
      local: [PG_OURS],
      containers: doda,
      volumes: [...dodaVolumes, { name: 'supabase_edge_runtime_old', project: 'old-project' }],
    });

    assert.equal(plan.blocked, null);
    assert.deepEqual(plan.targets, [PG_OURS]);
  });

  it('멈춘 컨테이너만 있는 다른 프로젝트도 막는다', () => {
    const plan = planRemoval({
      owned: [PG_OURS],
      local: [PG_OURS],
      containers: doda.map((c) => ({ ...c, running: false })),
      volumes: dodaVolumes,
    });

    assert.equal(plan.blocked.kind, 'unverifiable-project');
    assert.deepEqual(plan.blocked.projects, ['doda-server']);
  });

  it('--skip-shared-check 여도 owned·사용 중 검사는 그대로 적용된다', () => {
    const plan = planRemoval({
      owned: [PG_OURS, KONG],
      local: [PG_OURS, KONG, PG_DODA],
      containers: doda.map((c) => ({ ...c, running: false })),
      volumes: [...dodaVolumes, { name: 'v', project: 'old-project' }],
      skipSharedCheck: true,
    });

    assert.equal(plan.blocked, null);
    assert.deepEqual(plan.targets, [PG_OURS]);
    assert.deepEqual(plan.skipped, [{ image: KONG, users: ['supabase_kong_doda-server'] }]);
  });

  it('owned 지만 로컬에 없는 이미지는 대상이 아니다', () => {
    const plan = planRemoval({ owned: [PG_OURS, STUDIO], local: [STUDIO], containers: [], volumes: [] });

    assert.deepEqual(plan.targets, [STUDIO]);
  });
});

describe('formatBytes', () => {
  it('Docker 와 같은 10진 단위', () => {
    assert.equal(formatBytes(0), '0B');
    assert.equal(formatBytes(26_800_000), '26.8MB');
    assert.equal(formatBytes(1_610_000_000), '1.61GB');
    assert.equal(formatBytes(212_000_000), '212MB');
  });
});
