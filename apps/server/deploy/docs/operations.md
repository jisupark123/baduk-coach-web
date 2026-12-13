# 일상 운영

명령은 저장소 루트 기준이다. `<ip>` 는 `terraform output public_ip` 값이다.

---

## 배포

```bash
apps/server/deploy/deploy.sh ubuntu@<ip>
```

하는 일:

1. 저장소 루트에서 `pnpm --filter next-hansu-server build` → `apps/server/dist/server.mjs`
2. VM 임시 경로로 업로드하고 sha256 을 대조한다
3. `/opt/next-hansu-relay/server.mjs` 를 같은 디렉토리 안 rename 으로 **원자적으로 교체**한다. 직전 파일은 `server.mjs.prev` 로 남긴다
4. `next-hansu-relay.service` 재시작 → VM 안에서 `http://127.0.0.1:8080/healthz` 를 최대 30초(`HEALTH_TIMEOUT`) 기다린다
5. 실패하면 `server.mjs.prev` 로 되돌리고 재시작한다. 첫 배포라 되돌릴 파일이 없으면 서비스를 멈추고 실패한 파일을 `server.mjs.failed` 로 옮긴다

재시작하는 1~2초 동안 들어온 요청은 Caddy 가 붙잡아 재시도한다(`caddy/Caddyfile` 의 `lb_try_duration`). 이미 열려 있던 WebSocket 은 끊기고, 웹이 다시 연결하거나 Supabase 로 전환한다.

### 배포가 잘 됐는지 확인

```bash
curl -fsS https://relay.example.com/healthz
ssh ubuntu@<ip> 'systemctl status next-hansu-relay --no-pager; ls -l /opt/next-hansu-relay'
```

---

## 롤백

직전 배포본이 VM 에 남아 있다. 한 단계만 되돌릴 수 있다.

```bash
ssh ubuntu@<ip> 'sudo cp -p /opt/next-hansu-relay/server.mjs.prev /opt/next-hansu-relay/server.mjs.new \
  && sudo mv -f /opt/next-hansu-relay/server.mjs.new /opt/next-hansu-relay/server.mjs \
  && sudo systemctl restart next-hansu-relay'
```

그보다 이전 버전이 필요하면 그 커밋을 체크아웃하고 `deploy.sh` 를 다시 실행한다.

---

## 환경변수 변경

`/etc/next-hansu-relay/env` 에 들어가는 값(서버 쪽 정의는 `src/config.ts`, [../../docs/CURSOR_RELAY.md](../../docs/CURSOR_RELAY.md#환경변수)):

| 변수                       | 필수 | 기본값      | 설명                                                                                          |
| -------------------------- | ---- | ----------- | --------------------------------------------------------------------------------------------- |
| `HOST`                     |      | `127.0.0.1` | cloud-init 이 `127.0.0.1`로 쓴다. Caddy 만 붙으므로 바꾸지 않는다                              |
| `PORT`                     |      | `8080`      | cloud-init 이 `8080`으로 쓴다. `caddy/Caddyfile`·`deploy.sh`의 `/healthz` 확인이 이 포트를 본다 |
| `SUPABASE_URL`             | ✓    |             | Terraform `supabase_url`                                                                      |
| `SUPABASE_PUBLISHABLE_KEY` | ✓    |             | Terraform `supabase_publishable_key`. secret 키를 넣지 않는다                                  |
| `ALLOWED_ORIGINS`          | ✓    |             | Terraform `allowed_origins`(쉼표로 이어 붙인다). 형식은 아래                                   |
| `MAX_CONNECTIONS`          |      | `2000`      | 서버 전체 연결 상한(join 전 연결 포함). 넘으면 새 연결을 `4429`로 닫는다. cloud-init 은 쓰지 않는다 |
| `RECHECK_INTERVAL_MS`      |      | `60000`     | 연결마다 방 멤버 여부를 다시 확인하는 주기(ms, ±20% 지터). cloud-init 은 쓰지 않는다            |

- 선택값(`MAX_CONNECTIONS`·`RECHECK_INTERVAL_MS`)은 없으면 기본값을 쓴다. 바꿀 때만 아래 A 로 한 줄을 더한다. 양의 정수가 아니면 서버가 시작하지 않는다.
- 필수값이 없거나 형식이 틀리면 서버는 `ERROR config detail=...`을 남기고 바로 끝난다. systemd 가 재시작을 반복하고 `/healthz`는 응답하지
  않는다([recovery.md](./recovery.md#환경변수-형식-오류로-시작하지-않을-때)).

`/etc/next-hansu-relay/env` 는 **최초 부팅 때 cloud-init 이 한 번 쓰고 끝이다.** `terraform.tfvars` 를 고쳐 `terraform apply` 해도 기존 인스턴스에는 반영되지 않는다(인스턴스가 교체되지 않게 `metadata` 변경을 무시한다 — [gotchas.md](./gotchas.md#terraform-변수를-바꿔도-기존-인스턴스에는-반영되지-않는다)).

방법은 둘 중 하나다.

**A. VM 에서 직접 고친다(빠름)**

```bash
ssh ubuntu@<ip>
sudoedit /etc/next-hansu-relay/env       # KEY=value 한 줄씩. 따옴표·공백 없이
sudo systemctl restart next-hansu-relay
```

같은 값을 `terraform.tfvars` 에도 고쳐 둔다. 그래야 인스턴스를 다시 만들 때 옛 값으로 돌아가지 않는다.

**B. 인스턴스를 새로 만든다** — [recovery.md](./recovery.md#인스턴스-재생성). 예약 IP 라 IP 는 그대로다.

`ALLOWED_ORIGINS` 는 쉼표로 이어 붙인 origin 목록이다(예: `https://example.com,https://www.example.com`). 브라우저가 보내는 `Origin` 헤더와
글자 그대로 비교하므로 그 모양(`scheme://host[:port]`)으로 적는다 — 경로 · 끝 슬래시를 붙이지 않고, 호스트는 소문자로, 기본 포트(`:443`·`:80`)는
적지 않는다. 어기면 서버가 시작하지 않는다. 고친 뒤에는 `curl -fsS http://127.0.0.1:8080/healthz`로 떴는지 확인한다.

---

## Caddy 설정 변경 (도메인 등)

원본은 `deploy/caddy/Caddyfile` 이고, 도메인은 `caddy.service` drop-in 의 `SITE_ADDRESS` 로 들어간다. 기존 인스턴스에 반영하려면:

```bash
# Caddyfile 을 바꿨다면
scp apps/server/deploy/caddy/Caddyfile ubuntu@<ip>:/tmp/Caddyfile
ssh ubuntu@<ip> 'sudo install -m 0644 /tmp/Caddyfile /etc/next-hansu-relay/Caddyfile \
  && sudo install -m 0644 /tmp/Caddyfile /etc/caddy/Caddyfile'

# 도메인을 바꿨다면
ssh ubuntu@<ip> 'sudoedit /etc/systemd/system/caddy.service.d/site-address.conf && sudo systemctl daemon-reload'

# 검증 후 반영
ssh ubuntu@<ip> 'sudo SITE_ADDRESS=relay.example.com caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile \
  && sudo systemctl restart caddy'
```

도메인을 바꾸면 새 이름으로 DNS A 레코드부터 등록한다. `terraform.tfvars` 의 `domain` 도 같이 고쳐 둔다.

---

## OS 업데이트와 재부팅

보안 업데이트는 `unattended-upgrades` 가 매일 자동으로 설치한다. **자동 재부팅은 하지 않는다.** 커널 업데이트 후에는 재부팅이 필요하다는 표시가 남는다.

```bash
ssh ubuntu@<ip> 'cat /var/run/reboot-required 2>/dev/null || echo "재부팅 필요 없음"'
ssh ubuntu@<ip> 'sudo reboot'
```

재부팅하면 Caddy 와 `next-hansu-relay.service` 가 자동으로 올라온다. iptables 규칙도 `/etc/iptables/rules.v4` 에서 다시 읽힌다. 재부팅 동안 웹은 Supabase 로 전환된다.

---

## Node 버전 올리기

cloud-init 이 NodeSource `node_24.x` 저장소를 등록해 두었으므로 24.x 안의 업데이트는 `unattended-upgrades` 가 아니라 일반 `apt upgrade` 로 들어온다.

```bash
ssh ubuntu@<ip> 'sudo apt-get update && sudo apt-get install -y nodejs && node --version && sudo systemctl restart next-hansu-relay'
```

메이저 버전을 바꾸려면 `cloud-init.yaml` 의 `setup_24.x` 와 버전 확인(`^v24\.`)을 고치고, 기존 인스턴스에는 VM 에서 NodeSource 설치 스크립트를 새 버전으로 다시 실행한다.

---

## 로그 보기

| 무엇                 | 어디                                                  |
| -------------------- | ----------------------------------------------------- |
| 릴레이 서버          | `journalctl -u next-hansu-relay`                           |
| Caddy(TLS · 프록시)  | `journalctl -u caddy`                                 |
| 최초 부팅(cloud-init) | `/var/log/cloud-init-output.log`, `/var/log/cloud-init.log` |
| 자동 업데이트        | `/var/log/unattended-upgrades/`                       |

```bash
ssh ubuntu@<ip> 'journalctl -u next-hansu-relay -n 100 --no-pager'
ssh ubuntu@<ip> 'journalctl -u next-hansu-relay -f'      # 실시간
```

---

## 서버 접속

```bash
ssh ubuntu@<ip>
```

22 번은 `admin_cidr` 에서만 열려 있다. 내 공인 IP 가 바뀌었으면 `terraform.tfvars` 의 `admin_cidr` 를 고치고 `terraform apply` 한다(Security List 만 바뀐다. plan 에서 인스턴스 교체가 없는지 확인).

---

## 상태 점검 한 번에

```bash
ssh ubuntu@<ip> '
  systemctl is-active next-hansu-relay caddy
  curl -fsS http://127.0.0.1:8080/healthz && echo " ← healthz"
  free -h; swapon --show; df -h /
  sudo iptables -L INPUT -n --line-numbers | head -20
'
```
