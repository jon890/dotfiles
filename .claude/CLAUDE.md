**사용자에게 하는 응답, 질문(AskUserQuestion 의 질문, 선택지, 설명 포함), 보고는 언제나 한국어로 쓴다.** 하위 에이전트나 worker 가 영어로 보고해도, 긴 작업 끝의 보고에서도 한국어로 옮겨 전한다(사용자 결정 2026-11-23).

@~/.agents/personal-rules.md

## Claude 전용

위의 개인 지침은 `.agents/personal-rules.md` 가 원본이다. 공통 규칙은 원본을 고친다. Codex 의 `.codex/AGENTS.md` 는 훅이 같은 원본에서 다시 만든다.

### 세션 환경

- `claude --resume` 뒤 Bash 의 `ORCA_TERMINAL_HANDLE` 이 옛 값이면 orca orchestration 이 `no_active_sender_terminal` 로 거절한다. `orca terminal list --json` 으로 이 저장소의 내 터미널을 찾아 `orca orchestration run-use --id <run> --from <h>` 로 다시 묶고 이후 Bash 앞에 `export ORCA_TERMINAL_HANDLE=<h>` 를 둔다.
- 비밀번호나 키 입력을 받는 명령(`sudo`, `ssh -t ... sudo`, 대화형 로그인)은 `!` 로 실행하라고 안내하지 않는다. `!` 는 터미널(TTY)이 없어 sudo 가 비밀번호를 묻지 못하고 `a terminal is required` 로 실패한다. 이런 명령은 "Orca 새 터미널 탭이나 터미널 앱에 붙여 넣어 실행하고 결과를 알려 달라" 고 안내한다. `!` 는 입력이 필요 없는 명령에만 쓴다(사용자 결정 2026-12-12).
