# 커서 릴레이 서버 운영 문서

실시간 커서 공유용 WebSocket 릴레이 서버(`apps/server`)의 인프라 구조와 최초 구성 방법. 처음 맡는 사람은 이 문서를 먼저 읽는다.

| 문서                            | 내용                                                    |
| ------------------------------- | ------------------------------------------------------- |
| **README.md** (이 문서)         | 전체 구조 · 리소스 · 준비물 · 최초 구성                 |
| [operations.md](./operations.md) | 배포 · 롤백 · 설정 변경 · 로그 · 서버 접속             |
| [recovery.md](./recovery.md)     | 장애 대응 · 인스턴스 재생성 · 인증서 문제 · 삭제        |
| [gotchas.md](./gotchas.md)       | 반드시 알아야 할 함정과 제약 (Always Free 회수 정책 등) |

---

## 전체 구조

```
    웹 앱 (Vercel)
       │ WSS /cursor
       ▼
  relay.example.com  (A → 인스턴스 퍼블릭 IP)
       │
  ┌────┴──────────────────── OCI VM.Standard.E2.1.Micro (Always Free) ───┐
  │                                                                       │
  │   Caddy (:80/:443 TCP, :443 UDP) ──reverse_proxy──▶ node server.mjs    │
  │     Let's Encrypt 자동 발급/갱신                    127.0.0.1:8080    │
  │                                                     (systemd)         │
  └───────────────────────────────────────────────────────────────────────┘
```

- 실시간 커서 공유만 이 서버를 거친다. DB · 인증 · Presence 는 그대로 Supabase 다.
- **서버가 죽어도 서비스는 유지된다.** 웹은 릴레이 연결에 실패하면 Supabase 경로로 자동 전환한다. 그래서 단일 인스턴스 · 무 SLA 구성을 감수한다([gotchas.md](./gotchas.md#단일-인스턴스-sla-없음)).
- doda 서버와 달리 Docker Compose 를 쓰지 않는다. 메모리 1GB 인스턴스라 Docker 데몬 몫을 아끼려고 **Node + systemd** 로 직접 돌린다.

### 인스턴스 안의 배치

```
/opt/baduk-relay/
  server.mjs            실행 파일(단일 번들). deploy.sh 가 rename 으로 원자적 교체
  server.mjs.prev       직전 배포본(롤백용)
  bin/bootstrap.sh      cloud-init 이 최초 부팅에 한 번 실행
/etc/baduk-relay/
  env                   환경변수(root 600). HOST · PORT · SUPABASE_URL · SUPABASE_PUBLISHABLE_KEY · ALLOWED_ORIGINS
                        (선택값 MAX_CONNECTIONS · RECHECK_INTERVAL_MS 는 operations.md "환경변수 변경")
  Caddyfile             Caddyfile 원본(→ /etc/caddy/Caddyfile)
/etc/systemd/system/
  baduk-relay.service   relay 사용자로 실행. Restart=always · 메모리 상한 · 샌드박싱
  caddy.service.d/site-address.conf   Caddyfile 의 {$SITE_ADDRESS}
```

서버 계약: `HOST=127.0.0.1`, `PORT=8080` 평문으로만 듣고, `GET /healthz` 가 200, WebSocket 경로는 `/cursor`. TLS 는 Caddy 가 종단한다.

---

## 리소스 목록

전부 Terraform(`deploy/terraform/`)이 만든다. Always Free 범위만 쓴다.

| 항목            | 값                                                                                      |
| --------------- | --------------------------------------------------------------------------------------- |
| 리전            | 변수 `region` (예: `ap-chuncheon-1`). Always Free 컴퓨트는 **홈 리전**에서만 만들 수 있다 |
| VCN             | `10.0.0.0/16` · 퍼블릭 서브넷 `10.0.1.0/24` · 인터넷 게이트웨이 · 라우트 테이블         |
| Security List   | 인바운드 TCP 22(`admin_cidr`만) · TCP 80 · TCP 443 · UDP 443 · ICMP 3/4(Path MTU)        |
| 인스턴스        | `VM.Standard.E2.1.Micro`(1/8 OCPU 버스트 · 1GB) · Ubuntu 24.04 최신 · 부트 볼륨 50GB    |
| 퍼블릭 IP       | 예약(reserved) IP. 인스턴스를 다시 만들어도 그대로다                                     |
| 로드밸런서      | 만들지 않는다                                                                           |

---

## 저장소 안의 파일

`apps/server/` 기준이다.

```
deploy/
  terraform/                 OCI 리소스(VCN · Security List · 인스턴스 · 예약 IP)
    terraform.tfvars.example 변수 예시. terraform.tfvars 는 gitignore
    .terraform.lock.hcl      프로바이더 버전 고정 — 커밋한다
  cloud-init.yaml            인스턴스 부팅 정의. Terraform 이 templatefile 로 값을 채운다
  caddy/Caddyfile            {$SITE_ADDRESS} → 127.0.0.1:8080. cloud-init.yaml 에 그대로 주입된다
  deploy.sh                  빌드 → 업로드 → 원자적 교체 → 재시작 → /healthz → 실패 시 롤백
  docs/                      이 문서들
```

---

## 준비물

### OCI 계정과 권한

1. OCI 계정(Always Free). 홈 리전을 한국(`ap-chuncheon-1` 또는 `ap-seoul-1`)으로 만든다. 홈 리전은 나중에 바꿀 수 없다.
2. **전용 compartment** 를 만든다(예: `baduk-relay`). 이 구성의 리소스는 전부 여기에만 생긴다.
3. 테넌시 관리자 계정을 그대로 쓰지 말고, **최소 권한 IAM 사용자**를 만든다.
   - 그룹(예: `baduk-relay-operators`)을 만들고 사용자를 넣는다.
   - 정책(테넌시에 생성):

     ```
     Allow group baduk-relay-operators to manage virtual-network-family in compartment baduk-relay
     Allow group baduk-relay-operators to manage instance-family in compartment baduk-relay
     Allow group baduk-relay-operators to use volume-family in compartment baduk-relay
     Allow group baduk-relay-operators to read app-catalog-listing in tenancy
     ```

     인스턴스 생성 권한은 OCI 공식 예시("Let users launch compute instances")를 따랐다. 가용 도메인 조회나 부트 볼륨 삭제에서 권한 오류가 나면 오류 메시지의 리소스 종류를 보고 이 compartment 범위로만 보강한다.
4. 그 사용자에 **API 키**를 등록하고 `~/.oci/config` 에 프로파일로 저장한다(콘솔 > 사용자 > API Keys > Add API Key 가 config 스니펫을 보여 준다). 개인키는 저장소 밖(`~/.oci/`)에 둔다.

### 도구

- Terraform 1.5 이상(`brew install terraform` 또는 Docker `hashicorp/terraform`)
- OCI CLI 는 필수는 아니다(문제 확인용으로 있으면 편하다)
- pnpm · ssh (배포용)

---

## 최초 구성

### 1. 변수 채우기

```bash
cd apps/server/deploy/terraform
cp terraform.tfvars.example terraform.tfvars
# terraform.tfvars 를 열어 OCID · 리전 · SSH 공개키 · admin_cidr · 도메인 · Supabase 값 · origin 을 채운다
```

`supabase_publishable_key` 는 웹 앱이 브라우저에 내보내는 공개 키와 같은 값이다. secret/service_role 키를 넣지 않는다(변수 검증이 `sb_secret_` 을 막는다).

### 2. plan → 사람이 확인 → apply

```bash
terraform init
terraform plan -out=tfplan
```

plan 결과에서 확인할 것:

- 새로 만들어지는 리소스가 VCN · 인터넷 게이트웨이 · 라우트 테이블 · Security List · 서브넷 · 인스턴스 · 예약 퍼블릭 IP **7개뿐**인지
- 인스턴스 `shape` 가 `VM.Standard.E2.1.Micro` 이고 `boot_volume_size_in_gbs` 가 50 인지
- Security List 의 22 번 `source` 가 내 `admin_cidr` 인지

확인했으면:

```bash
terraform apply tfplan
```

`Out of capacity` / `Out of host capacity` 로 실패하면 그 가용 도메인에 Always Free 마이크로 자리가 없다는 뜻이다. `availability_domain_number` 를 바꾸거나 시간을 두고 다시 시도한다.

apply 가 끝나면 출력을 확인한다.

```bash
terraform output
# public_ip, ssh_command, dns_record, availability_domain, image_name
```

### 3. DNS 등록

`dns_record` 출력대로 도메인의 **A 레코드**를 퍼블릭 IP 로 등록한다. Cloudflare 를 쓴다면 **DNS only(회색 구름)** 로 둔다 — 프록시를 켜면 TLS 를 Cloudflare 가 먼저 종단해, Caddy 가 직접 인증서를 받는 이 구성과 맞지 않는다.

```bash
dig +short relay.example.com   # 퍼블릭 IP 가 나오면 된다
```

Caddy 는 DNS 가 맞춰질 때까지 인증서 발급을 재시도한다. DNS 를 늦게 등록해도 인스턴스를 다시 만들 필요는 없다.

### 4. cloud-init 완료 대기

첫 부팅은 패키지 업그레이드 · Node · Caddy 설치 때문에 1/8 OCPU 에서 10분 이상 걸릴 수 있다.

```bash
ssh ubuntu@<public_ip> 'sudo cloud-init status --wait; tail -n 20 /var/log/cloud-init-output.log'
```

`[baduk-relay] 부트스트랩 완료` 가 보이면 된다. 이 시점에 `baduk-relay.service` 는 실행 파일이 없어 **시작이 건너뛰어진 상태(inactive)** 가 정상이다.

### 5. 첫 배포

저장소 어디서든:

```bash
apps/server/deploy/deploy.sh ubuntu@<public_ip>
```

배포가 끝나면 바깥에서 확인한다.

```bash
curl -fsS https://relay.example.com/healthz
```

이후 배포 · 롤백 · 설정 변경은 [operations.md](./operations.md).

---

## 아직 안 되어 있는 것

- **모니터링/알람 없음** — 서버가 죽어도 알려 주는 장치가 없다. 웹이 Supabase 로 전환되므로 사용자 영향은 작지만, 오래 죽어 있으면 아무도 모른다.
- **CI 배포 없음** — `deploy.sh` 를 사람이 실행한다.
- **음성(TURN) 미구성** — [gotchas.md](./gotchas.md#음성turn-을-올릴-때) 참고.
