import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { accountId, branchOf, duration, isNewer, limitsByAccount, pickLimits, render, shortPath } from "./statusline.ts"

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

test("첫 줄에 폴더와 모델을 띠로 잇고 둘째 줄에 컨텍스트와 사용률을 막대로 낸다", () => {
  const window = (used: number, hours: number) => ({ used, resetsAt: NOW + hours * HOUR })
  const limits = { session: window(84, 1.5), weekly: window(58, 72), fable: window(0, 72) }
  assert.deepEqual(plain(render({ ...input, effort: { level: "high" } }, limits, NOW)).split("\n"), [
    " \uf07b  / \ue0b0 \uf2db  Opus 5.6 · high \ue0b0",
    "컨텍스트 ━━━━━━━━━━━━ 42%   5시간 ━━━━━━━━ 84% 1h30m   주간 ━━━━━━━━ 58% 3d0h   Fable ━━━━━━━━ 0% 3d0h",
  ])
})

test("띠 안의 글자마다 배경색이 있어 중간이 비지 않는다", () => {
  const [line] = render({ ...input, effort: { level: "high" } }, {}, NOW).split("\n")
  let back = false
  for (const [, codes, text] of line.matchAll(/\x1b\[([\d;]+)m([^\x1b]*)/g)) {
    if (codes === "0") back = false
    if (codes.startsWith("48;")) back = true
    if (text && text !== "\ue0b0") assert.ok(back, `배경이 없는 글자: ${JSON.stringify(text)}`)
  }
})

test("컨텍스트 막대는 70%부터 노란색, 85%부터 빨간색이고 80%부터 셋째 줄에 압축하라고 알린다", () => {
  const at = (used_percentage: number) => render({ ...input, context_window: { used_percentage } }, {}, NOW)
  assert.ok(at(69).includes("158;206;106m69%"))
  assert.ok(at(70).includes("224;175;104m70%"))
  assert.ok(at(85).includes("247;118;142m85%"))
  assert.doesNotMatch(plain(at(79)), /compact/)
  assert.match(plain(at(80)).split("\n")[2], /80% 찼습니다\. \/compact 로 압축하세요$/)
})

test("새 버전이 있을 때만 셋째 줄에 claude update 를 알리고, 압축 안내와 함께 나온다", () => {
  const lines = (release: object, used_percentage = 42) => plain(render({ ...input, context_window: { used_percentage } }, {}, NOW, release)).split("\n")
  assert.match(lines({ installed: "2.1.357", latest: "2.1.358" })[2], /2\.1\.358 이 나왔습니다\(지금 2\.1\.357\)\. claude update/)
  assert.equal(lines({ installed: "2.1.357", latest: "2.1.357" }).length, 2)
  assert.equal(lines({ installed: "2.1.357" }).length, 2)
  assert.match(lines({ installed: "2.1.357", latest: "2.1.358" }, 83)[2], /\/compact.*claude update/)
})

test("버전은 숫자로 비교하고, 버전 꼴이 아니면 새 버전으로 보지 않는다", () => {
  assert.ok(isNewer("2.1.100", "2.1.99"))
  assert.ok(isNewer("3.0.0", "2.9.9"))
  assert.ok(!isNewer("2.1.99", "2.1.100"))
  assert.ok(!isNewer("<html>", "2.1.99"))
  assert.ok(!isNewer("2.1.99", undefined))
})

test("막대의 제목은 굵고 밝게, 남은 시간은 흐리게 쓴다", () => {
  const line = render(input, { weekly: { used: 58, resetsAt: NOW + 72 * HOUR } }, NOW)
  for (const name of ["컨텍스트", "주간"]) assert.ok(line.includes(`\x1b[1m\x1b[38;2;192;202;245m${name}\x1b[0m`), name)
  assert.ok(line.includes("\x1b[38;2;107;115;148m3d0h"))
})

test("effort 는 굵은 하늘색으로 강조하고, 값이 없으면 자리를 비운다", () => {
  assert.ok(render({ ...input, effort: { level: "high" } }, {}, NOW).includes("\x1b[1m\x1b[38;2;125;207;255mhigh\x1b[0m"))
  assert.doesNotMatch(plain(render(input, {}, NOW)), /·/)
})

test("초기화 시각이 지난 사용률과 값이 없는 칸은 보이지 않는다", () => {
  assert.doesNotMatch(plain(render(input, { weekly: { used: 99, resetsAt: NOW - 1 } }, NOW)), /주간/)
  assert.equal(plain(render({ cwd: "/" }, {}, NOW)), " \uf07b  / \ue0b0")
})

test("홈 폴더는 ~ 로 줄이고, 긴 경로는 가운데를 빼며, 이름만 비슷한 폴더는 그대로 둔다", () => {
  assert.equal(shortPath("/Users/me", "/Users/me"), "~")
  assert.equal(shortPath("/Users/me/projects/app", "/Users/me"), "~/projects/app")
  assert.equal(shortPath("/Users/me2/app", "/Users/me"), "/Users/me2/app")
  assert.equal(shortPath("/Users/me/projects/some-long-repo/worktrees/some-long-repo/feature-login", "/Users/me"), "~/projects/…/some-long-repo/feature-login")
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
