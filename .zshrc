# 기본 Zsh 설정
setopt HIST_IGNORE_ALL_DUPS
bindkey -e
WORDCHARS=${WORDCHARS//[\/]}

# .zshrc.d 설정 로드
if [ -d "${ZDOTDIR:-$HOME}/.zshrc.d" ]; then
  for file in "${ZDOTDIR:-$HOME}/.zshrc.d"/*.sh; do
    if [ -f "$file" ]; then
      source "$file"
    fi
  done
fi

# alias - 조건부 설정 (프로그램이 설치되어 있을 때만)
if command -v eza >/dev/null 2>&1; then
  alias ls="eza"
fi

if command -v zenith >/dev/null 2>&1; then
  alias top="zenith"
fi

if command -v bat >/dev/null 2>&1; then
  alias cat="bat"
fi

# intellij terminal 한글 깨짐 수정
export LANG=ko_KR.UTF-8
export LC_ALL=ko_KR.UTF-8

# Run fastfetch on terminal startup only if it's installed
if command -v fastfetch >/dev/null 2>&1; then
  fastfetch
fi

# colima 를 쓰는 머신에서만 그 소켓을 쓴다. 맥북은 Docker Desktop(desktop-linux 컨텍스트)을 쓴다
[ -S "$HOME/.colima/default/docker.sock" ] && export DOCKER_HOST="unix://$HOME/.colima/default/docker.sock"

# bun completions
[ -s "$HOME/.bun/_bun" ] && source "$HOME/.bun/_bun"

# bun
export BUN_INSTALL="$HOME/.bun"
export PATH="$BUN_INSTALL/bin:$PATH"

# pnpm
export PNPM_HOME="$HOME/Library/pnpm"
case ":$PATH:" in
  *":$PNPM_HOME:"*) ;;
  *) export PATH="$PNPM_HOME:$PATH" ;;
esac
# pnpm end

# zoxide 초기화 (반드시 마지막에 위치해야 함)
if (( ${+commands[zoxide]} )); then
  # zoxide는 .zshrc 최하단에서 초기화되지만, .zshrc.d/ 내 zim/kube-ps1이
  # 먼저 로드되면서 _ZO_DOCTOR 오탐이 발생하므로 진단 비활성화
  export _ZO_DOCTOR=0
  eval "$(zoxide init zsh)"

  # zoxide 별칭 설정
  alias cd="z"
  alias cdi="zi"
fi

# sops 가 age 키를 macOS 기본 자리(~/Library/Application Support/sops/age) 대신 ~/.config/sops/age 에서 읽게 한다. 키가 있는 머신에서만 쓴다
[ -f "$HOME/.config/sops/age/keys.txt" ] && export SOPS_AGE_KEY_FILE="$HOME/.config/sops/age/keys.txt"

export PATH="$HOME/.local/bin:$PATH"

# >>> grok installer >>>
export PATH="$HOME/.grok/bin:$PATH"
# 완성 경로(fpath)는 zim 의 compinit 보다 먼저 ~/.zshrc.d/grok.sh 에서 더한다. 여기서 compinit 을 다시 부르면 zim 이 경고를 낸다
# <<< grok installer <<<

# Orca 는 CODEX_HOME 을 계정 폴더로 두고 그 packages 는 ~/.codex/packages 링크라, codex update 가 설치 방식을 알아보지 못한다. update 만 실제 설치 위치로 돌린다
codex() {
  if [ "$1" = update ]; then CODEX_HOME="$HOME/.codex" command codex "$@"
  else command codex "$@"; fi
}
