#!/usr/bin/env bash
# 운영 서비스(katago-server)와 함께 쓰는 리눅스 서버에서 `pnpm dev -- --tailscale`을 자원 상한 안에 띄운다(docs/LOCAL_DEV.md §10).
#
# 사용법:
#   scripts/dev/shared-host.sh setup    상한(systemd slice)과 rootless Docker 설정 파일을 만든다(한 번만)
#   scripts/dev/shared-host.sh start    백그라운드로 띄운다. SSH 가 끊겨도 계속 돈다
#   scripts/dev/shared-host.sh exec <명령...>   이미지 받기·설치 같은 무거운 명령을 같은 상한 안에서 실행한다
#   scripts/dev/shared-host.sh logs | status
#   scripts/dev/shared-host.sh stop     dev 서버·Docker 를 모두 내린다(DB 볼륨은 남는다)
#
# - dev 서버와 rootless Docker(데몬·컨테이너)를 모두 badukdev.slice 에 넣어 합계로 제한한다. 상한을 넘으면 이 안의 프로세스만 죽는다.
# - 스왑은 쓰지 않는다. 호스트 가용 메모리가 모자라거나 스왑이 늘면 감시 루프가 slice 전체를 내린다.
set -euo pipefail

SLICE=badukdev.slice
UNIT=badukdev
MEMORY_MAX=4G
CPU_QUOTA=600%
# 띄울 때 필요한 가용 메모리 / 도는 동안 지킬 가용 메모리 / 허용하는 스왑 증가량 (MB)
START_AVAILABLE_MB=10240
MIN_AVAILABLE_MB=${BADUKDEV_MIN_AVAILABLE_MB:-6144}
MAX_SWAP_GROWTH_MB=512

SELF=$(readlink -f "$0")
ROOT=$(cd "$(dirname "$SELF")/../.." && pwd)
CONFIG=${XDG_CONFIG_HOME:-$HOME/.config}
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
export DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock

fail() {
  echo "[shared-host] $*" >&2
  exit 1
}

available_mb() { awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo; }
swap_used_mb() { awk '/^SwapTotal:/ { t = $2 } /^SwapFree:/ { f = $2 } END { print int((t - f) / 1024) }' /proc/meminfo; }

use_node() {
  local nvm=${NVM_DIR:-$HOME/.nvm}/nvm.sh version
  version=$(cat "$ROOT/.nvmrc")
  [ -s "$nvm" ] || return 0

  # nvm 은 -eu 에서 돌지 않는다
  set +eu
  # shellcheck disable=SC1090
  . "$nvm"
  nvm use "$version" >/dev/null || fail "먼저 nvm install $version 을 실행하세요."
  set -eu
}

# 상한이 실제로 걸리지 않으면 아무것도 띄우지 않는다
require_slice() {
  [ -f "$CONFIG/systemd/user/$SLICE" ] || fail "먼저 setup 을 실행하세요."
  systemctl --user start "$SLICE"
  local cgroup=/sys/fs/cgroup$(systemctl --user show "$SLICE" -p ControlGroup --value)
  [ "$(cat "$cgroup/memory.max")" != max ] && [ "$(cat "$cgroup/memory.swap.max")" = 0 ] || fail "$SLICE 에 메모리 상한이 걸리지 않았습니다."
}

require_docker() {
  systemctl --user start docker.service 2>/dev/null || fail "rootless Docker 가 없습니다(docs/LOCAL_DEV.md §10)."
  [ "$(systemctl --user show docker.service -p Slice --value)" = "$SLICE" ] || fail "docker.service 가 $SLICE 밖에 있습니다. setup 뒤 Docker 를 다시 띄우세요."
  docker info --format '{{.SecurityOptions}}' 2>/dev/null | grep -q rootless || fail "$DOCKER_HOST 가 rootless Docker 가 아닙니다."
}

setup() {
  local units=$CONFIG/systemd/user daemon=$CONFIG/docker/daemon.json

  mkdir -p "$units/docker.service.d" "$(dirname "$daemon")"
  cat > "$units/$SLICE" <<UNIT_FILE
[Unit]
Description=baduk-coach-web 개발 서버 자원 상한

[Slice]
MemoryMax=$MEMORY_MAX
MemorySwapMax=0
CPUQuota=$CPU_QUOTA
CPUWeight=20
TasksMax=4096
UNIT_FILE
  printf '[Service]\nSlice=%s\n' "$SLICE" > "$units/docker.service.d/badukdev.conf"

  if [ -e "$daemon" ]; then
    echo "[shared-host] $daemon 이 이미 있어 그대로 둡니다. cgroup-parent·default-network-opts 를 확인하세요."
  else
    # 컨테이너도 같은 상한에 넣고, 공개 포트는 LAN 이 아니라 127.0.0.1 에만 연다
    cat > "$daemon" <<DAEMON
{
  "exec-opts": ["native.cgroupdriver=systemd"],
  "cgroup-parent": "$SLICE",
  "ip": "127.0.0.1",
  "default-network-opts": { "bridge": { "com.docker.network.bridge.host_binding_ipv4": "127.0.0.1" } },
  "log-driver": "local"
}
DAEMON
  fi

  systemctl --user daemon-reload
  require_slice
  echo "[shared-host] 상한을 만들었습니다: 메모리 $MEMORY_MAX, 스왑 0, CPU $CPU_QUOTA"
}

# unit 안에서 돈다: 명령을 띄우고 호스트 메모리를 감시한다
guard() {
  local swap_start available swap
  swap_start=$(swap_used_mb)
  "$@" &
  local child=$!

  while kill -0 "$child" 2>/dev/null; do
    available=$(available_mb)
    swap=$(($(swap_used_mb) - swap_start))
    if [ "$available" -lt "$MIN_AVAILABLE_MB" ] || [ "$swap" -gt "$MAX_SWAP_GROWTH_MB" ]; then
      echo "[shared-host] 운영 서비스를 지키려고 개발 서버를 내립니다(가용 ${available}MB, 스왑 증가 ${swap}MB)."
      systemctl --user --no-block stop "$SLICE"
      exit 1
    fi
    sleep 2
  done
  wait "$child"
}

require_available() {
  local available
  available=$(available_mb)
  [ "$available" -ge "$START_AVAILABLE_MB" ] || fail "가용 메모리 ${available}MB 가 기준 ${START_AVAILABLE_MB}MB 보다 적어 띄우지 않습니다."
}

command=${1:-}
[ $# -gt 0 ] && shift

case "$command" in
  setup) setup ;;
  start)
    ! systemctl --user is-active --quiet "$UNIT" || fail "이미 떠 있습니다. 다시 띄우려면 먼저 stop 을 실행하세요."
    require_available
    require_slice
    require_docker
    use_node
    systemd-run --user --unit="$UNIT" --collect --slice="$SLICE" --nice=10 --working-directory="$ROOT" \
      --setenv=PATH="$PATH" --setenv=DOCKER_HOST="$DOCKER_HOST" "$SELF" _guard pnpm dev -- --tailscale
    echo "[shared-host] 띄웠습니다. 주소는 'logs'에서 확인하세요."
    ;;
  exec)
    [ $# -gt 0 ] || fail "사용법: exec <명령...>"
    require_available
    require_slice
    use_node
    exec systemd-run --user --scope --quiet --collect --slice="$SLICE" --nice=10 -- "$SELF" _guard "$@"
    ;;
  _guard) guard "$@" ;;
  logs) exec journalctl --user -u "$UNIT" -n 100 -f -o cat ;;
  status)
    systemctl --user --no-pager status "$SLICE" || true
    echo "호스트 가용 메모리 $(available_mb)MB, 스왑 사용 $(swap_used_mb)MB"
    ;;
  stop) systemctl --user stop "$SLICE" ;;
  *) fail "사용법: $0 <setup|start|exec|logs|status|stop>" ;;
esac
