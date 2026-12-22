import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { accountId, branchOf, duration, limitsByAccount, pickLimits, render } from "./statusline.ts"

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
})

test("설정 폴더에서 Orca 계정 id 를 읽고 기본 폴더는 기본 계정으로 본다", () => {
  assert.equal(accountId("/x/orca/claude-profiles/ab-12/home"), "ab-12")
  assert.equal(accountId(undefined), "claude-system-default")
})

test("초기화 시각이 지난 사용률은 보이지 않고 컨텍스트는 보인다", () => {
  const text = plain(render(input, { weekly: { used: 99, resetsAt: NOW - 1 } }, NOW))
  assert.match(text, /컨텍스트 ███░░░░░ 42%/)
  assert.doesNotMatch(text, /주간/)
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

test("남은 시간을 일, 시간, 분으로 쓴다", () => {
  assert.deepEqual([duration(103 * HOUR), duration(90 * 60000), duration(59000)], ["4일 7시간", "1시간 30분", "0분"])
})
