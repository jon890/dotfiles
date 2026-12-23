import assert from "node:assert/strict"
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { accountId, branchOf, countCalls, duration, limitsByAccount, pickLimits, render } from "./statusline.ts"

const NOW = 1_800_000_000_000
const HOUR = 3_600_000
const orca = (used: number, updatedAt = NOW) => ({ status: "ok", updatedAt, weekly: { usedPercent: used, resetsAt: NOW + 50 * HOUR }, session: null, fableWeekly: { usedPercent: 3, resetsAt: NOW + 50 * HOUR } })
const input = { rate_limits: { seven_day: { used_percentage: 77, resets_at: (NOW + HOUR) / 1000 } }, context_window: { used_percentage: 42 }, model: { display_name: "Opus 5.6" }, cwd: "/" }
const plain = (text: string) => text.replace(/\x1b\[\d+m/g, "")

test("활성 계정과 쉬는 계정의 사용률을 계정 id 로 나누고 읽지 못한 계정은 뺀다", () => {
  const got = limitsByAccount({
    rateLimits: {
      claude: { ...orca(19), usageMetadata: { readingAccount: { accountId: "a" } } },
      inactiveClaudeAccounts: [
        { accountId: "b", rateLimits: orca(50) },
        { accountId: "c", rateLimits: { ...orca(1), status: "error" } },
      ],
    },
  })
  assert.deepEqual([got.a.weekly?.used, got.b.weekly?.used, got.c], [19, 50, undefined])
})

test("Orca 의 값이 이 계정 것이면 그 값을, 오래됐거나 다른 계정이면 Claude Code 가 준 값을 쓴다", () => {
  const cached = limitsByAccount({ rateLimits: { inactiveClaudeAccounts: [{ accountId: "a", rateLimits: orca(19) }, { accountId: "old", rateLimits: orca(5, NOW - HOUR) }] } })
  assert.equal(pickLimits(input, cached, "a", NOW).weekly?.used, 19)
  assert.equal(pickLimits(input, cached, "old", NOW).weekly?.used, 77)
  assert.equal(pickLimits(input, cached, "none", NOW).weekly?.used, 77)
  assert.equal(pickLimits(input, null, "a", NOW).weekly?.used, 77)
  const both = { rate_limits: { ...input.rate_limits, five_hour: { used_percentage: 30, resets_at: NOW / 1000 } } }
  const filled = pickLimits(both, cached, "a", NOW)
  assert.deepEqual([filled.weekly?.used, filled.session?.used], [19, 30], "Orca 에 없는 5시간 값만 채운다")
})

test("설정 폴더에서 Orca 계정 id 를 읽고 기본 폴더는 기본 계정으로 본다", () => {
  assert.equal(accountId("/x/orca/claude-profiles/ab-12/home"), "ab-12")
  assert.equal(accountId(undefined), "claude-system-default")
})

test("OMC 상태 줄과 같은 모양으로 모델, 세션 시간, 컨텍스트, 호출 수, 사용률을 낸다", () => {
  const window = (used: number, hours: number) => ({ used, resetsAt: NOW + hours * HOUR })
  const counts = { offset: 0, start: NOW - 2881 * 60_000, tools: 2414, agents: 11, skills: 9 }
  const text = plain(render({ ...input, effort: { level: "high" }, context_window: { used_percentage: 83 } }, { session: window(84, 1.5), weekly: window(58, 72), fable: window(0, 72) }, counts, NOW))
  assert.deepEqual(text.split("\n").slice(1), [
    "Model: Opus 5.6 | effort:high | session:2881m | ctx:[########--]83% COMPRESS? | 🔧2414 🤖11 ⚡9",
    "5h:[#######-]84%(1h30m) wk:[#####---]58%(3d0h) fable:[--------]0%(3d0h)",
    "[!] ctx 83% >= 80% threshold - run /compact",
  ])
})

test("초기화 시각이 지난 사용률과 0 인 호출 수, 80% 아래의 안내는 보이지 않는다", () => {
  const text = plain(render(input, { weekly: { used: 99, resetsAt: NOW - 1 } }, { offset: 0, start: null, tools: 3, agents: 0, skills: 0 }, NOW))
  assert.match(text, /ctx:\[####------\]42% \| 🔧3$/)
  const at = (used_percentage: number) => plain(render({ ...input, context_window: { used_percentage } }, {}, null, NOW))
  assert.match(at(79), /79%$/)
  assert.match(at(80), /80% COMPRESS\?\n\[!\] ctx 80%/)
  assert.match(at(85), /85% CRITICAL\n\[!\] ctx 85%/)
  assert.doesNotMatch(text, /wk:|🤖|⚡|\[!\]/)
})

test("대화 기록은 늘어난 부분만 세고, 쓰다 만 줄은 다음에 세며, 기록이 짧아지면 처음부터 센다", () => {
  const file = join(mkdtempSync(join(tmpdir(), "statusline-")), "t.jsonl")
  const call = (...names: string[]) => JSON.stringify({ type: "assistant", timestamp: new Date(NOW).toISOString(), message: { content: names.map((name) => ({ type: "tool_use", name })) } })
  const half = call("Skill")
  writeFileSync(file, `${call("Bash", "Agent")}\n${half.slice(0, 20)}`)
  const first = countCalls(file, null)
  assert.deepEqual([first.start, first.tools, first.agents, first.skills], [NOW, 2, 1, 0])
  appendFileSync(file, `${half.slice(20)}\n`)
  const second = countCalls(file, first)
  assert.deepEqual([second.tools, second.agents, second.skills], [3, 1, 1])
  assert.deepEqual(countCalls(file, second), second)
  writeFileSync(file, `${call("Bash")}\n`)
  assert.equal(countCalls(file, second).tools, 1)
})

test("일반 저장소와 워크트리의 브랜치를 읽고 저장소가 아니면 비운다", () => {
  const root = mkdtempSync(join(tmpdir(), "statusline-"))
  mkdirSync(join(root, "repo/.git/worktrees/w"), { recursive: true })
  mkdirSync(join(root, "repo/src"))
  mkdirSync(join(root, "w"))
  writeFileSync(join(root, "repo/.git/HEAD"), "ref: refs/heads/main\n")
  writeFileSync(join(root, "repo/.git/worktrees/w/HEAD"), "ref: refs/heads/feat/a\n")
  writeFileSync(join(root, "w/.git"), `gitdir: ${join(root, "repo/.git/worktrees/w")}\n`)
  assert.equal(branchOf(join(root, "repo/src")), "main")
  assert.equal(branchOf(join(root, "w")), "feat/a")
  assert.equal(branchOf("/"), null)
})

test("남은 시간을 1d2h 나 1h30m 꼴로 쓴다", () => {
  assert.deepEqual([duration(103 * HOUR), duration(90 * 60000), duration(59000)], ["4d7h", "1h30m", "0h0m"])
})
