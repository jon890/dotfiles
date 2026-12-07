#!/usr/bin/env python3
"""Codex 홈마다 신뢰를 기다리는 hook 을 신뢰로 기록한다.

왜: Orca 는 Codex 계정마다 홈(CODEX_HOME)을 따로 쓰고, hook 신뢰 기록도 홈마다 따로 있다.
nhn-dev 플러그인 hook 은 실행 파일이라 플러그인이 갱신될 때마다 내용 해시가 바뀌어 Codex worker 가
"Hooks need review" 화면에서 멈춘다. 사용자 결정(2026-12-03): 이 스크립트는 에이전트가 돌려도 된다.

대상 홈: Orca 의 codex-accounts/*/home, codex-runtime-home/home, ~/.codex.
`codex app-server` 의 hooks/list 로 trustStatus 가 untrusted, modified 인 hook 의 currentHash 를 읽는다.
currentHash 는 "<명령 해시>/<내용 해시>" 다. 명령 해시는 trusted_hash, 내용 해시는 trusted_content_hash 에 쓴다.
바꾸기 전에 config.toml 을 config.toml.bak-hook-trust-<시각> 으로 백업한다.

사용: python3 codex-trust-hooks.py [cwd1,cwd2,...]   (기본: Orca 에 등록된 저장소 몇 곳)
출력: 홈마다 TRUSTED <홈> <개수> <키들>, OK-ALREADY <홈>, PROBE-FAIL <홈> <cwd> <이유>
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
PROBE = os.path.join(HERE, 'codex-hooks-list.mjs')
DEFAULT_CWDS = ['~/personal/fos-skills', '~/personal/fos-assistant']


def codex_homes() -> list[str]:
    orca = os.path.expanduser('~/Library/Application Support/orca')
    accounts = os.path.join(orca, 'codex-accounts')
    homes = []
    if os.path.isdir(accounts):
        homes += [os.path.join(accounts, d, 'home') for d in sorted(os.listdir(accounts)) if os.path.isdir(os.path.join(accounts, d, 'home'))]
    homes += [os.path.join(orca, 'codex-runtime-home', 'home'), os.path.expanduser('~/.codex')]
    return [h for h in homes if os.path.isfile(os.path.join(h, 'config.toml'))]


def pending_hooks(home: str, cwds: list[str]) -> dict[str, str]:
    pending: dict[str, str] = {}
    for cwd in cwds:
        r = subprocess.run(['node', PROBE, cwd], env={**os.environ, 'CODEX_HOME': home}, capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            print('PROBE-FAIL', home, cwd, r.stderr.strip()[-200:])
            continue
        for entry in json.loads(r.stdout)['result']['data']:
            for hook in entry.get('hooks') or []:
                if hook.get('enabled') is not False and hook.get('trustStatus') in ('untrusted', 'modified') and hook.get('currentHash'):
                    pending[hook['key']] = hook['currentHash']
    return pending


def write_trust(cfg: str, pending: dict[str, str]) -> None:
    text = open(cfg, encoding='utf-8').read()
    shutil.copy2(cfg, cfg + time.strftime('.bak-hook-trust-%Y%m%d%H%M'))
    for key, value in pending.items():
        command_hash, _, content_hash = value.partition('/')
        head = f'[hooks.state.{json.dumps(key)}]'
        body = f'trusted_hash = {json.dumps(command_hash)}\n' + (f'trusted_content_hash = {json.dumps(content_hash)}\n' if content_hash else '')
        # 같은 표의 옛 trusted_hash, trusted_content_hash 줄을 새 줄로 바꾼다
        pattern = re.escape(head) + r'\n(?:trusted_hash = "[^"]*"\n|trusted_content_hash = "[^"]*"\n)*'
        if re.search(pattern, text):
            text = re.sub(pattern, lambda _m: head + '\n' + body, text, count=1)
        else:
            text = text.rstrip('\n') + f'\n\n{head}\n{body}'
    open(cfg, 'w', encoding='utf-8').write(text)


def main() -> int:
    cwds = [os.path.expanduser(c) for c in (sys.argv[1].split(',') if len(sys.argv) > 1 else DEFAULT_CWDS)]
    for home in codex_homes():
        pending = pending_hooks(home, cwds)
        if not pending:
            print('OK-ALREADY', home)
            continue
        write_trust(os.path.join(home, 'config.toml'), pending)
        print('TRUSTED', home, len(pending), ', '.join(sorted(pending)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
