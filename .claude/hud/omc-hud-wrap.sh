#!/bin/sh
# Claude Code 는 상태줄을 터미널 폭보다 좁게 그려 끝을 … 로 자른다.
# OMC HUD 가 COLUMNS 를 줄바꿈 폭으로 쓰므로 여백만큼 줄여 넘긴다.
# 사용자 이름과 node 경로를 박지 않는다. 회사 맥과 맥북이 같은 파일을 쓴다.
# 상태줄은 대화가 오갈 때마다 다시 불린다. node 를 매번 띄우면 한 번에 CPU 0.4초가 들어
# 세션이 많을 때 맥 전체가 느려진다(2026-12-04 측정). 그래서 세션과 폭마다 마지막 출력을
# OMC_HUD_CACHE_SEC(기본 5)초 동안 다시 쓴다. 0 이면 캐시를 쓰지 않는다.
# node 를 띄우지 않는 것이 목적이라 이 파일은 sh 로 둔다.

if [ "${COLUMNS:-0}" -gt 0 ]; then
  COLUMNS=$((COLUMNS - ${OMC_HUD_MARGIN:-10}))
  export COLUMNS
fi

# OMC HUD 는 매 호출마다 세션 상태(hud-stdin-cache.json)를 작업 폴더의 .omc/state 에 쓴다.
# 작업 폴더 파일이 계속 바뀌면 대화창에 변경 알림이 뜨고 비용·토큰 정보가 그대로 보인다.
# 상태 폴더를 작업 폴더 밖 임시 폴더로 옮긴다(사용자 결정 2026-12-18).
OMC_STATE_DIR="${OMC_STATE_DIR:-${TMPDIR:-/tmp}/omc-state}"
export OMC_STATE_DIR

input=$(cat)
ttl=${OMC_HUD_CACHE_SEC:-5}
sid=$(printf '%s' "$input" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)

cache=""
if [ -n "$sid" ] && [ "$ttl" -gt 0 ]; then
  dir="${TMPDIR:-/tmp}/omc-hud-cache"
  mkdir -p "$dir" 2>/dev/null
  cache="$dir/${sid}-${COLUMNS:-0}"
  if [ -f "$cache" ]; then
    now=$(date +%s)
    mtime=$(stat -f %m "$cache" 2>/dev/null || stat -c %Y "$cache" 2>/dev/null || echo 0)
    if [ $((now - mtime)) -lt "$ttl" ]; then
      cat "$cache"
      exit 0
    fi
  fi
fi

NODE_BIN="$(command -v node || echo "$HOME/.local/share/mise/shims/node")"
HUD="$(dirname "$0")/omc-hud.mjs"

if [ -z "$cache" ]; then
  printf '%s' "$input" | exec "$NODE_BIN" "$HUD"
fi

out=$(printf '%s' "$input" | "$NODE_BIN" "$HUD")
printf '%s\n' "$out"
# 다른 호출이 반쯤 쓴 파일을 읽지 않게 임시 파일에 쓴 뒤 옮긴다
printf '%s\n' "$out" > "$cache.$$" && mv -f "$cache.$$" "$cache"
