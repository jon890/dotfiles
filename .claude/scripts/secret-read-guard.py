#!/usr/bin/env python3
"""비밀값이 있을 법한 파일을 화면에 내보내는 Bash 명령을 거절한다.

사용자 결정(2026-12-15, 2026-12-17 지침에서 훅으로 옮김): 비밀값(키, 토큰, 비밀번호, 훅 주소)은
화면과 세션 출력에 내보내지 않는다. 확인은 길이, 앞 4자, 일치 여부, 응답 코드로만 한다.

에이전트는 설정 파일을 볼 때 습관처럼 cat, sed, grep, git show 를 쓴다.
그 출력은 그대로 세션 기록에 남는다. 그래서 아래 둘이 함께 보이는 명령을 거절하고
Python 으로 읽어 필요한 판정(키 이름, 길이, 일치 여부)만 출력하라고 안내한다.

- 내용을 출력하는 명령: cat, less, more, head, tail, sed, awk, grep, egrep, rg, bat, nl, strings, xxd, od,
  git show, git log -p, git diff, git blame
- 비밀값이 있을 법한 파일: .env 와 .env.* (예시 파일 .example, .sample, .template 은 뺀다),
  application*.yml, application*.yaml, application*.properties, Jenkinsfile, *credentials*, *secret*,
  *.pem, *.key, *.p12, *.jks, id_rsa*, id_ed25519*, .npmrc, .netrc, .pgpass

출력하지 않는 형태는 통과시킨다. grep 의 -c, -l, -L, -q 와 출력이 /dev/null 로 가는 명령이다.
heredoc 본문과 Python 같은 다른 해석기의 인자는 보지 않는다.
grep, rg, sed, awk 의 검색어와 스크립트 인자는 파일이 아니라 보지 않는다.
git 이 추적하는 소스 코드(SOURCE_NAME)는 이름에 credential 이나 secret 이 있어도 통과시킨다(사용자 결정 2026-12-23).
추적하는지 확인하지 못하면 거절한다. 설정 파일과 키 파일은 추적하더라도 거절한다.
예외로 JENKINSFILE_REPOS 의 저장소가 추적하는 Jenkinsfile 은 통과시킨다(사용자 결정 2026-12-23). 다른 저장소의 것은 거절한다.

PreToolUse 훅으로 쓴다. 입력을 고치지 않고 `permissionDecision: deny` 와 안내 문구만 낸다.
판정하지 못하면 아무것도 내지 않는다.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import subprocess
import sys

READERS = {
    "cat", "less", "more", "head", "tail", "sed", "awk", "gawk", "grep", "egrep", "fgrep", "rg", "bat",
    "nl", "strings", "xxd", "od", "hexdump",
}
GIT_READERS = {"show", "diff", "blame", "log"}
QUIET_GREP = re.compile(r"^-[A-Za-z]*[clLq][A-Za-z]*$|^--(count|files-with-matches|files-without-match|quiet|silent)$")
EXAMPLE = re.compile(r"\.(example|sample|template|dist)$", re.I)
SECRET_NAME = re.compile(
    r"""(^\.env(\..+)?$
        |^application([-.][\w-]+)?\.(ya?ml|properties)$
        |^jenkinsfile$
        |credential
        |secret
        |\.(pem|key|p12|jks|pfx)$
        |^id_(rsa|ed25519|ecdsa)
        |^\.(npmrc|netrc|pgpass)$)""",
    re.I | re.X,
)


SOURCE_NAME = re.compile(r"\.(java|kt|py|ts|tsx|js|mjs)$", re.I)
JENKINSFILE_REPOS = ("~/personal/fos-home-infra",)
PATTERN_FIRST = {"grep", "egrep", "fgrep", "rg", "sed", "awk", "gawk"}
PATTERN_OPTION = re.compile(r"^-[A-Za-z]*[ef]|^--(regexp|file|files|expression)(=|$)")


def without_pattern(head: str, args: list[str]) -> list[str]:
    """검색어나 스크립트인 첫 인자를 뺀다. -e 나 -f 로 줬으면 첫 인자가 파일일 수 있어 빼지 않는다."""
    if head not in PATTERN_FIRST or any(PATTERN_OPTION.match(a) for a in args):
        return args
    first = next((i for i, a in enumerate(args) if not a.startswith("-")), None)
    return args if first is None else args[:first] + args[first + 1:]


def tracked_source(token: str, cwd: str | None, revision: bool) -> bool:
    """git 이 추적하는 소스 코드인지 본다. revision 은 `git show <커밋>:<경로>` 처럼 커밋에서 읽는 경우다."""
    if not SOURCE_NAME.search(token):
        return False
    if revision and re.match(r"^[\w./~^@-]+:[^/]", token):
        return True
    if cwd is None:
        return False
    path = os.path.realpath(os.path.join(cwd, os.path.expanduser(token)))
    try:
        done = subprocess.run(
            ["git", "-C", os.path.dirname(path), "ls-files", "--error-unmatch", "--", path],
            capture_output=True, timeout=3, check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return done.returncode == 0


def tracked_jenkinsfile(token: str, cwd: str | None, revision: bool) -> bool:
    """JENKINSFILE_REPOS 의 저장소나 그 워크트리가 추적하는 Jenkinsfile 인지 본다. 확인하지 못하면 False 다."""
    if token.rsplit("/", 1)[-1] != "Jenkinsfile" or cwd is None:
        return False
    from_commit = revision and re.match(r"^[\w./~^@-]+:[^/]", token)
    path = "" if from_commit else os.path.expanduser(token)
    # 글자 그대로인 앞쪽 폴더에서 저장소를 찾는다. 와일드카드 뒤는 git 이 푼다.
    folder = os.path.join(cwd, re.split(r"[*?\[]", path)[0].rpartition("/")[0])

    def git(*args: str) -> str | None:
        done = subprocess.run(["git", "-C", folder, *args], capture_output=True, text=True, timeout=3, check=False)
        return done.stdout.strip() if done.returncode == 0 else None

    try:
        common = git("rev-parse", "--path-format=absolute", "--git-common-dir")
        allowed = {os.path.realpath(os.path.join(os.path.expanduser(r), ".git")) for r in JENKINSFILE_REPOS}
        if not common or os.path.realpath(common) not in allowed:
            return False
        return bool(from_commit) or git("ls-files", "--error-unmatch", "--", os.path.join(cwd, path)) is not None
    except (OSError, subprocess.SubprocessError):
        return False


def moved(cwd: str | None, target: str) -> str | None:
    """cd 나 -C 로 옮긴 폴더. 변수나 명령 치환이 들어 알 수 없으면 None 이다."""
    if re.search(r"[$`*?]", target):
        return None
    target = os.path.expanduser(target)
    if os.path.isabs(target):
        return target
    return None if cwd is None else os.path.join(cwd, target)


def strip_heredocs(command: str) -> str:
    """heredoc 본문을 지운다. 본문은 다른 해석기가 읽는 글이라 판정 대상이 아니다."""
    out: list[str] = []
    lines = command.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        out.append(line)
        tags = re.findall(r"<<-?\s*['\"]?([A-Za-z_][\w]*)['\"]?", line)
        i += 1
        for tag in tags:
            while i < len(lines) and lines[i].strip() != tag:
                i += 1
            i += 1
    return "\n".join(out)


def is_secret_path(token: str) -> bool:
    path = token.split(":", 1)[1] if re.match(r"^[\w./~^-]+:[^/]", token) and not token.startswith("/") else token
    name = path.rstrip("/").rsplit("/", 1)[-1]
    if not name or EXAMPLE.search(name):
        return False
    return bool(SECRET_NAME.search(name))


def segments(command: str) -> list[list[str]]:
    """; && || | 줄바꿈으로 나눈 단순 명령마다 낱말 목록을 돌려준다."""
    result: list[list[str]] = []
    for part in re.split(r"\|\||&&|[;|\n]", command):
        part = part.strip()
        if not part:
            continue
        try:
            words = shlex.split(part, comments=True)
        except ValueError:
            words = part.split()
        if words:
            result.append(words)
    return result


def offending(command: str, cwd: str | None = None) -> str | None:
    for words in segments(strip_heredocs(command)):
        # 앞의 환경 변수 대입과 sudo, command 같은 감싸기를 뗀다
        while words and (re.match(r"^\w+=", words[0]) or words[0] in {"sudo", "command", "exec", "time", "nohup"}):
            words = words[1:]
        if not words:
            continue
        head = words[0].rsplit("/", 1)[-1]
        args = words[1:]
        if head == "cd":
            cwd = moved(cwd, args[0]) if len(args) == 1 else None
            continue
        here = cwd
        if any(a in {">/dev/null", "/dev/null"} for a in args) and ">" in " ".join(args):
            continue
        if head == "git":
            # -C <폴더>, -c <설정> 은 값을 함께 떼어야 하위 명령을 찾는다
            rest: list[str] = []
            skip = False
            for i, a in enumerate(args):
                if skip:
                    skip = False
                    if args[i - 1] == "-C":
                        here = moved(here, a)
                    continue
                if a in {"-C", "-c"}:
                    skip = True
                    continue
                rest.append(a)
            sub = next((a for a in rest if not a.startswith("-")), None)
            args = rest[rest.index(sub) + 1:] if sub in rest else rest
            if sub not in GIT_READERS:
                continue
            if sub == "log" and not any(a in {"-p", "--patch"} or a.startswith("-p") for a in rest):
                continue
            if sub == "show" and any(a in {"--stat", "--name-only", "--name-status"} for a in rest):
                continue
            if sub == "diff" and any(a in {"--stat", "--name-only", "--name-status", "--quiet"} for a in rest):
                continue
        elif head in READERS:
            if head in {"grep", "egrep", "fgrep", "rg"} and any(QUIET_GREP.match(a) for a in args):
                continue
        else:
            continue
        for token in without_pattern(head, args):
            if token.startswith("-"):
                continue
            if not is_secret_path(token) or tracked_source(token, here, head == "git"):
                continue
            if not tracked_jenkinsfile(token, here, head == "git"):
                return token
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except Exception:
        return 0
    if payload.get("tool_name") != "Bash":
        return 0
    tool_input = payload.get("tool_input")
    if not isinstance(tool_input, dict) or not isinstance(tool_input.get("command"), str):
        return 0
    try:
        target = offending(tool_input["command"], payload.get("cwd"))
    except Exception:
        return 0
    if not target:
        return 0
    json.dump(
        {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": (
                    f"`{target}` 는 비밀값이 있을 수 있는 파일이라 내용을 화면에 내보내는 명령을 쓰지 않는다. "
                    "Python 으로 읽어 키 이름, 길이, 앞 4자, 일치 여부 같은 필요한 판정만 출력한다. "
                    "개수만 필요하면 grep -c 를 쓴다(사용자 결정 2026-12-15)."
                ),
            }
        },
        sys.stdout,
        ensure_ascii=False,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
