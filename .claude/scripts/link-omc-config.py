#!/usr/bin/env python3
"""Orca 프로필마다 .omc-config.json 을 ~/.claude/.omc-config.json 심볼릭 링크로 맞춘다.

원본은 git 으로 관리하는 ~/.claude/.omc-config.json 하나다.
Orca 는 프로필마다 설정 폴더를 따로 두어서, 링크가 없으면 그 프로필의 OMC 는 원본 설정(bashHistory 끄기 등)을 읽지 못한다.
omc-setup 은 설정을 임시 파일에 쓴 뒤 mv 로 덮어써서 링크를 일반 파일로 바꾼다. 그 뒤에도 이 스크립트를 다시 돌린다.

일반 파일이 있으면 같은 폴더에 .omc-config.json.bak-<시각> 으로 옮기고 링크를 만든다.
원본에 없는 키가 있으면 알려 준다. 원본에 합치지는 않는다(설치 시각처럼 그 프로필에만 맞는 값이 섞여 있다).

사용법: link-omc-config.py [--check] [--source <원본>] [--profiles <프로필 home 상위 폴더>]
--check 는 바꾸지 않고, 맞지 않는 프로필이 있으면 종료 코드 1 을 낸다.
"""

import argparse
import datetime
import json
import os
import pathlib
import sys

DEFAULT_SOURCE = pathlib.Path.home() / ".claude" / ".omc-config.json"
DEFAULT_PROFILES = pathlib.Path.home() / "Library" / "Application Support" / "orca" / "claude-profiles"
NAME = ".omc-config.json"


def read_keys(file):
    try:
        data = json.loads(file.read_text())
    except (OSError, ValueError):
        return set()
    return set(data) if isinstance(data, dict) else set()


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--source", type=pathlib.Path, default=DEFAULT_SOURCE)
    parser.add_argument("--profiles", type=pathlib.Path, default=DEFAULT_PROFILES)
    args = parser.parse_args(argv)

    if not args.source.is_file():
        print(f"원본이 없다: {args.source}", file=sys.stderr)
        return 2
    source = args.source.resolve()
    source_keys = read_keys(source)
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    mismatched = 0

    for home in sorted(args.profiles.glob("*/home")):
        target = home / NAME
        if target.is_symlink() and pathlib.Path(os.readlink(target)) == source:
            print(f"맞음 {target}")
            continue
        mismatched += 1
        if args.check:
            print(f"다름 {target}")
            continue
        if target.is_symlink():
            target.unlink()
        elif target.exists():
            extra = read_keys(target) - source_keys
            backup = target.with_name(f"{NAME}.bak-{stamp}")
            target.rename(backup)
            note = f", 원본에 없는 키: {', '.join(sorted(extra))}" if extra else ""
            print(f"옮김 {target} -> {backup.name}{note}")
        target.symlink_to(source)
        print(f"연결 {target}")

    return 1 if args.check and mismatched else 0


if __name__ == "__main__":
    sys.exit(main())
