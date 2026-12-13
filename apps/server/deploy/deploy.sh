#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# 릴레이 서버를 빌드해 VM 에 배포한다.
#
#   ./deploy/deploy.sh <ssh 대상>        예) ./deploy/deploy.sh ubuntu@203.0.113.10
#
# 1. 저장소 루트에서 pnpm --filter next-hansu-server build → apps/server/dist/server.mjs
# 2. VM 임시 경로로 업로드 + sha256 대조
# 3. /opt/next-hansu-relay/server.mjs 를 rename 으로 원자적 교체(직전 파일은 server.mjs.prev 로 보관)
# 4. next-hansu-relay.service 재시작 → VM 안에서 http://127.0.0.1:8080/healthz 확인
# 5. 실패하면 server.mjs.prev 로 되돌리고 재시작한다. 첫 배포라 되돌릴 파일이 없으면 서비스를 멈춘다.
#
# ssh 대상 사용자는 비밀번호 없는 sudo 가 되어야 한다(OCI Ubuntu 이미지의 ubuntu 사용자는 기본으로 된다).
# 접속 옵션(키 파일 등)은 ~/.ssh/config 에 둔다.
# ---------------------------------------------------------------------------
# 원격 명령의 값(임시 경로·해시·타임아웃)은 일부러 로컬에서 전개해 넘긴다
# shellcheck disable=SC2029
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "사용법: $0 <ssh 대상>   예) $0 ubuntu@203.0.113.10" >&2
  exit 2
fi
TARGET="$1"

DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$DIR/../../.." && pwd)"
ARTIFACT="$REPO_ROOT/apps/server/dist/server.mjs"
# VM 안에서 기다릴 최대 시간(초)
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-30}"
[[ "$HEALTH_TIMEOUT" =~ ^[0-9]+$ ]] || { echo "HEALTH_TIMEOUT 은 초 단위 정수여야 한다" >&2; exit 2; }

log()  { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
err()  { printf '  \033[31m✗\033[0m %s\n' "$*" >&2; }

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

# --- 빌드 -----------------------------------------------------------------
log "서버 빌드 (pnpm --filter next-hansu-server build)"
(cd "$REPO_ROOT" && pnpm --filter next-hansu-server build)
[ -s "$ARTIFACT" ] || { err "빌드 산출물이 없다: $ARTIFACT"; exit 1; }
LOCAL_SHA="$(sha256 "$ARTIFACT")"
ok "$(wc -c < "$ARTIFACT" | tr -d ' ')B · sha256 ${LOCAL_SHA:0:12}…"

# --- 업로드 ---------------------------------------------------------------
log "업로드 → $TARGET"
REMOTE_TMP="$(ssh "$TARGET" 'mktemp /tmp/next-hansu-relay-server.XXXXXX')"
cleanup() { ssh "$TARGET" "rm -f '$REMOTE_TMP'" >/dev/null 2>&1 || true; }
trap cleanup EXIT
ssh "$TARGET" "cat > '$REMOTE_TMP'" < "$ARTIFACT"
ok "임시 경로 $REMOTE_TMP"

# --- 교체·재시작·확인 (VM 안에서 root 로) ---------------------------------
log "교체 · 재시작 · /healthz 확인"
# 원격 스크립트는 따옴표 친 heredoc 이라 로컬에서 전개되지 않는다. 값은 인자로 넘긴다.
if ssh "$TARGET" "sudo bash -s -- '$REMOTE_TMP' '$LOCAL_SHA' '$HEALTH_TIMEOUT'" <<'REMOTE'
set -euo pipefail
# 스크립트 본문을 stdin 으로 받으므로, 전체를 함수로 감싸 다 읽은 뒤 실행한다.
# 그래야 안의 명령이 stdin 을 읽어도 남은 스크립트를 삼키지 않는다.
main() {
  exec </dev/null
  SRC="$1"; WANT_SHA="$2"; TIMEOUT="$3"
  APP_DIR=/opt/next-hansu-relay
  BIN="$APP_DIR/server.mjs"
  SERVICE=next-hansu-relay.service

  say()  { printf '  %s\n' "$*"; }

  # 인스턴스 생성 직후라면 cloud-init 이 끝날 때까지 기다린다(오류 여부는 아래 점검이 판단한다)
  cloud-init status --wait >/dev/null 2>&1 || true
  systemctl cat "$SERVICE" >/dev/null 2>&1 || { say "✗ $SERVICE 가 없다 — /var/log/cloud-init-output.log 를 확인할 것"; exit 1; }
  command -v node >/dev/null || { say "✗ node 가 없다 — /var/log/cloud-init-output.log 를 확인할 것"; exit 1; }

  GOT_SHA="$(sha256sum "$SRC" | awk '{print $1}')"
  [ "$GOT_SHA" = "$WANT_SHA" ] || { say "✗ 업로드 파일 sha256 불일치"; exit 1; }

  # 같은 디렉토리 안에서 rename 해야 원자적이다
  install -o root -g root -m 0644 "$SRC" "$BIN.new"
  HAD_PREV=0
  if [ -f "$BIN" ]; then
    cp -p "$BIN" "$BIN.prev"
    HAD_PREV=1
  fi
  mv -f "$BIN.new" "$BIN"
  say "✓ 교체 완료 (이전 파일 보관: $HAD_PREV)"

  healthy() {
    local i
    for ((i = 0; i < TIMEOUT; i++)); do
      if systemctl is-active --quiet "$SERVICE" && curl -fsS -o /dev/null --max-time 2 http://127.0.0.1:8080/healthz; then
        return 0
      fi
      sleep 1
    done
    return 1
  }

  systemctl restart "$SERVICE"
  if healthy; then
    say "✓ /healthz 200"
    exit 0
  fi

  say "✗ /healthz 실패 — 최근 로그:"
  journalctl -u "$SERVICE" -n 30 --no-pager || true

  if [ "$HAD_PREV" = 1 ]; then
    say "↩ 이전 파일로 되돌린다"
    cp -p "$BIN.prev" "$BIN.new"
    mv -f "$BIN.new" "$BIN"
    systemctl restart "$SERVICE"
    if healthy; then
      say "✓ 롤백 후 /healthz 200"
    else
      say "✗ 롤백 후에도 /healthz 실패"
    fi
  else
    # 첫 배포라 되돌릴 파일이 없다. 깨진 파일을 치우고 멈춰 재시작 루프를 끊는다
    say "↩ 되돌릴 이전 파일이 없다 — 서비스를 멈추고 실패한 파일을 server.mjs.failed 로 옮긴다"
    systemctl stop "$SERVICE" || true
    mv -f "$BIN" "$BIN.failed"
  fi
  exit 1
}
main "$@"
REMOTE
then
  ok "배포 완료"
else
  err "배포 실패 — 위 로그를 확인할 것 (docs/recovery.md)"
  exit 1
fi
