import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { accountId, branchOf, duration, elapsed, limitsByAccount, pickLimits, render, shortPath, startedAt } from "./statusline.ts"

const NOW = 1_800_000_000_000
const HOUR = 3_600_000
const orca = (used: number, updatedAt = NOW) => ({ status: "ok", updatedAt, weekly: { usedPercent: used, resetsAt: NOW + 50 * HOUR }, session: null, fableWeekly: { usedPercent: 3, resetsAt: NOW + 50 * HOUR } })
const input = { rate_limits: { seven_day: { used_percentage: 77, resets_at: (NOW + HOUR) / 1000 } }, context_window: { used_percentage: 42 }, model: { display_name: "Opus 5.6" }, cwd: "/" }
const plain = (text: string) => text.replace(/\x1b\[[\d;]+m/g, "")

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

test("폴더와 브랜치, 모델과 세션 시간과 컨텍스트 사용량, 사용률을 한 줄씩 낸다", () => {
  const window = (used: number, hours: number) => ({ used, resetsAt: NOW + hours * HOUR })
  const limits = { session: window(84, 1.5), weekly: window(58, 72), fable: window(0, 72) }
  const lines = plain(render({ ...input, effort: { level: "high" } }, limits, NOW - 95 * 60_000, NOW)).split("\n")
  assert.deepEqual(lines, [
    "\uf07b  /",
    "Opus 5.6 high · 1시간 35분   컨텍스트 ━━━━━━━━━━━━ 42%",
    "5시간 ━━━━━━━━ 84% 1h30m   주간 ━━━━━━━━ 58% 3d0h   Fable ━━━━━━━━ 0% 3d0h",
  ])
})

test("컨텍스트가 80% 이상 차면 /compact 를 권하고, 70%부터 노란색, 85%부터 빨간색이다", () => {
  const at = (used_percentage: number) => render({ ...input, context_window: { used_percentage } }, {}, null, NOW)
  assert.match(plain(at(79)), /79%$/)
  assert.match(plain(at(80)), /80%  \/compact 권장$/)
  const [green, yellow, red] = ["158;206;106", "224;175;104", "247;118;142"]
  assert.ok(at(69).includes(`${green}m69%`))
  assert.ok(at(70).includes(`${yellow}m70%`))
  assert.ok(at(85).includes(`${red}m85%`))
})

test("effort 는 굵은 하늘색으로 강조하고, 값이 없으면 자리를 비운다", () => {
  assert.ok(render({ ...input, effort: { level: "high" } }, {}, null, NOW).includes("\x1b[1m\x1b[38;2;125;207;255mhigh\x1b[0m"))
  assert.match(plain(render(input, {}, NOW - 5 * 60_000, NOW)), /Opus 5\.6 · 5분 /)
})

test("초기화 시각이 지난 사용률과 값이 없는 칸은 보이지 않는다", () => {
  assert.doesNotMatch(plain(render(input, { weekly: { used: 99, resetsAt: NOW - 1 } }, null, NOW)), /주간|·/)
  assert.equal(plain(render({ cwd: "/" }, {}, null, NOW)), "\uf07b  /")
})

test("홈 폴더는 ~ 로 줄이고, 긴 경로는 가운데를 빼며, 이름만 비슷한 폴더는 그대로 둔다", () => {
  assert.equal(shortPath("/Users/me", "/Users/me"), "~")
  assert.equal(shortPath("/Users/me/projects/app", "/Users/me"), "~/projects/app")
  assert.equal(shortPath("/Users/me2/app", "/Users/me"), "/Users/me2/app")
  assert.equal(shortPath("/Users/me/projects/some-long-repo/worktrees/some-long-repo/feature-login", "/Users/me"), "~/projects/…/some-long-repo/feature-login")
})

test("세션 시간은 분, 시간, 일 단위로 쓴다", () => {
  assert.deepEqual([5, 95, 2881].map((min) => elapsed(min * 60_000)), ["5분", "1시간 35분", "2일 0시간"])
})

test("세션 시작은 대화 기록에서 처음 나오는 시각이고, 시각이 없거나 쓰다 만 줄이면 비운다", () => {
  const file = join(mkdtempSync(join(tmpdir(), "statusline-")), "t.jsonl")
  const row = JSON.stringify({ timestamp: new Date(NOW).toISOString() })
  writeFileSync(file, `{"type":"mode"}\n깨진 줄\n${row}\n${JSON.stringify({ timestamp: new Date(NOW + HOUR).toISOString() })}\n`)
  assert.equal(startedAt(file), NOW)
  writeFileSync(file, row)
  assert.equal(startedAt(file), null)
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
