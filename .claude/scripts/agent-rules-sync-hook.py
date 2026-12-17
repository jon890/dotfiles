#!/usr/bin/env python3
"""개인 지침 원본을 고치면 Codex 지침을 바로 다시 만든다.

원본은 `~/.agents/personal-rules.md` 이고 `~/.agents/scripts/sync-agent-rules.py` 가 `~/.codex/AGENTS.md` 를 만든다.
사람이나 에이전트가 원본만 고치고 sync 를 잊으면 Codex 가 옛 지침을 읽는다. 지침 문장으로 막지 않고 이 훅이 돌린다
(사용자 결정 2026-12-17).

두 곳에서 부른다.
- PostToolUse(Edit, Write, MultiEdit): 고친 파일이 원본이면 sync 를 돌린다.
- git pre-commit(`--pre-commit`): 원본이 스테이징됐으면 sync 를 돌리고 `.codex/AGENTS.md` 를 함께 스테이징한다.
  Bash 로 원본을 고친 경우도 커밋에서 잡는다.

판정하지 못하거나 sync 가 실패해도 작업을 막지 않는다. 실패 이유만 stderr 에 한 줄 남긴다.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys

HOME = os.path.expanduser("~")
SOURCE = os.path.join(HOME, ".agents", "personal-rules.md")
SYNC = os.path.join(HOME, ".agents", "scripts", "sync-agent-rules.py")
TARGET = ".codex/AGENTS.md"


def run_sync() -> bool:
    done = subprocess.run([sys.executable, SYNC], capture_output=True, text=True)
    if done.returncode != 0:
        sys.stderr.write(f"sync-agent-rules 실패: {(done.stderr or done.stdout).strip().splitlines()[-1:]}\n")
        return False
    return True


def post_tool_use() -> int:
    try:
        payload = json.load(sys.stdin)
    except Exception:
        return 0
    path = (payload.get("tool_input") or {}).get("file_path")
    if isinstance(path, str) and os.path.realpath(path) == os.path.realpath(SOURCE):
        run_sync()
    return 0


def pre_commit() -> int:
    staged = subprocess.run(["git", "diff", "--cached", "--name-only"], capture_output=True, text=True, cwd=HOME)
    if ".agents/personal-rules.md" not in staged.stdout.split():
        return 0
    if run_sync():
        subprocess.run(["git", "add", TARGET], cwd=HOME)
    return 0


if __name__ == "__main__":
    sys.exit(pre_commit() if "--pre-commit" in sys.argv else post_tool_use())
