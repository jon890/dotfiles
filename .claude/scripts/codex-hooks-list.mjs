// CODEX_HOME 의 Codex 로 `codex app-server` 를 띄워 hooks/list 응답 한 줄(JSON-RPC)을 stdout 에 낸다.
// 사용: CODEX_HOME=<홈> node codex-hooks-list.mjs [cwd]
// codex-trust-hooks.py 가 부른다. app-server 는 stdin 이 닫히면 답하기 전에 끝나므로 응답을 받을 때까지 열어 둔다.
import { spawn } from 'node:child_process'

const cwd = process.argv[2] || process.cwd()
const child = spawn(process.env.CODEX_BIN || 'codex', ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'] })
let buffer = ''
const timer = setTimeout(() => { console.error('codex app-server 가 25초 안에 답하지 않았다'); child.kill('SIGKILL'); process.exit(1) }, 25000)
child.on('error', (e) => { console.error(`codex app-server 를 띄우지 못했다: ${e.message}`); process.exit(1) })
child.stdout.on('data', (chunk) => {
  buffer += chunk
  let at
  while ((at = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, at)
    buffer = buffer.slice(at + 1)
    try {
      if (JSON.parse(line).id === 2) { console.log(line); clearTimeout(timer); child.kill('SIGKILL'); process.exit(0) }
    } catch {}
  }
})
for (const message of [
  { id: 1, method: 'initialize', params: { clientInfo: { name: 'codex-trust-hooks', version: '0' } } },
  { method: 'initialized' },
  { id: 2, method: 'hooks/list', params: { cwds: [cwd] } },
]) child.stdin.write(`${JSON.stringify(message)}\n`)
