# grok CLI 완성. zim(completion 모듈)이 compinit 을 부르기 전에 fpath 에 더해야 읽힌다
[ -d "$HOME/.grok/completions/zsh" ] && fpath=("$HOME/.grok/completions/zsh" $fpath)
