// Claude Code 상태 줄. 예전 OMC 상태 줄과 같은 모양으로 낸다(사용자 결정 2026-12-23).
//   [폴더] | branch:<브랜치>
//   Model: <모델> | effort:<effort> | session:<분>m | ctx:[####------]42% | 🔧도구 🤖에이전트 ⚡스킬 호출 수
//   5h:[##------]20%(1h28m) wk:[...] fable:[...]
//   [!] 컨텍스트가 80% 이상일 때만 나오는 안내
// 사용률은 Orca 가 계산한 값(`orca account list --json`)을 쓴다(사용자 결정 2026-12-22).
// 상태 줄은 대화가 오갈 때마다 불려서, 그릴 때는 저장한 값만 읽고 5분이 지났으면 뒤에서 `--refresh` 를 띄워 다시 읽는다.
// 저장 파일에는 계정 id 와 퍼센트, 초기화 시각만 둔다. 이메일은 저장하지 않는다.
// 호출 수와 세션 시작 시각은 대화 기록에서 센다. 기록이 수십 MB 까지 커져서, 세션마다 읽은 자리를 저장하고 늘어난 부분만 읽는다.
// Orca 값이 없거나 30분보다 오래됐거나 이 세션의 계정 것이 아니면 Claude Code 가 넘긴 rate_limits 를 쓴다.
import { execFile, spawn } from "node:child_process"
import { closeSync, mkdirSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

type Window = { used: number; resetsAt: number }
type Counts = { offset: number; start: number | null; tools: number; agents: number; skills: number }
type Limits = { weekly?: Window; session?: Window; fable?: Window; updatedAt: number }

const REFRESH_MS = 5 * 60 * 1000
const STALE_MS = 30 * 60 * 1000
const CTX_WARN = 70
const CTX_COMPACT = 80
const CTX_CRITICAL = 85
const DIR = process.env.STATUSLINE_DIR || join(tmpdir(), "claude-statusline")
const CACHE = join(DIR, "limits.json")
const TRIED = join(DIR, "tried")

const color = (code: number, text: string) => `\x1b[${code}m${text}\x1b[0m`
const dim = (text: string) => color(2, text)

export function level(percent: number): number {
  return percent >= 90 ? 31 : percent >= 70 ? 33 : 32
}

export function duration(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60000))
  const [d, h, m] = [Math.floor(min / 1440), Math.floor((min % 1440) / 60), min % 60]
  return d ? `${d}d${h}h` : `${h}h${m}m`
}

function bar(percent: number, width: number, code: number): string {
  const filled = Math.min(width, Math.max(0, Math.round((percent / 100) * width)))
  return `[${color(code, "#".repeat(filled))}${dim("-".repeat(width - filled))}]`
}

function contextPart(percent: number): string {
  const code = percent >= CTX_CRITICAL ? 31 : percent >= CTX_WARN ? 33 : 32
  const note = percent >= CTX_CRITICAL ? " CRITICAL" : percent >= CTX_COMPACT ? " COMPRESS?" : ""
  return `ctx:${bar(percent, 10, code)}${color(code, `${percent}%${note}`)}`
}

// 대화 기록에서 앞서 읽은 자리 뒤의 줄만 센다. 끝나지 않은 마지막 줄은 다음에 읽는다. 기록이 짧아졌으면 처음부터 센다
export function countCalls(file: string, before: Counts | null): Counts {
  const size = statSync(file).size
  const counts: Counts = before && before.offset <= size ? { ...before } : { offset: 0, start: null, tools: 0, agents: 0, skills: 0 }
  if (size === counts.offset) return counts
  const chunk = Buffer.alloc(size - counts.offset)
  const fd = openSync(file, "r")
  let read = 0
  try {
    read = readSync(fd, chunk, 0, chunk.length, counts.offset)
  } finally {
    closeSync(fd)
  }
  const end = chunk.subarray(0, read).lastIndexOf(10) + 1
  counts.offset += end
  for (const line of chunk.toString("utf8", 0, end).split("\n")) {
    if (counts.start !== null && !line.includes('"tool_use"')) continue
    let row: any
    try {
      row = JSON.parse(line)
    } catch {
      continue
    }
    if (counts.start === null) counts.start = Date.parse(row?.timestamp) || null
    if (row?.type !== "assistant" || !Array.isArray(row.message?.content)) continue
    for (const block of row.message.content) {
      if (block?.type !== "tool_use") continue
      counts.tools++
      if (block.name === "Agent" || block.name === "Task") counts.agents++
      if (block.name === "Skill") counts.skills++
    }
  }
  return counts
}

// git 을 띄우지 않고 .git/HEAD 를 읽는다. 워크트리의 .git 은 `gitdir: <경로>` 한 줄이다
export function branchOf(dir: string): string | null {
  for (let at = resolve(dir); ; at = dirname(at)) {
    const git = join(at, ".git")
    try {
      const folder = statSync(git).isDirectory() ? git : resolve(at, readFileSync(git, "utf8").replace(/^gitdir:\s*/, "").trim())
      const head = readFileSync(join(folder, "HEAD"), "utf8").trim()
      return head.startsWith("ref: refs/heads/") ? head.slice(16) : head.slice(0, 8)
    } catch {
      if (dirname(at) === at) return null
    }
  }
}

function toWindow(raw: any): Window | undefined {
  return typeof raw?.usedPercent === "number" && typeof raw?.resetsAt === "number" ? { used: raw.usedPercent, resetsAt: raw.resetsAt } : undefined
}

function toLimits(raw: any): Limits | null {
  if (raw?.status !== "ok" || typeof raw.updatedAt !== "number") return null
  return { weekly: toWindow(raw.weekly), session: toWindow(raw.session), fable: toWindow(raw.fableWeekly), updatedAt: raw.updatedAt }
}

// Orca 응답을 계정 id 마다의 값으로 줄인다
export function limitsByAccount(result: any): Record<string, Limits> {
  const found: Record<string, Limits> = {}
  const put = (id: unknown, raw: unknown) => {
    const limits = toLimits(raw)
    if (typeof id === "string" && limits) found[id] = limits
  }
  for (const row of result?.rateLimits?.inactiveClaudeAccounts ?? []) put(row?.accountId, row?.rateLimits)
  const active = result?.rateLimits?.claude
  put(active?.usageMetadata?.readingAccount?.accountId, active)
  return found
}

// Orca 프로필의 설정 폴더는 `claude-profiles/<계정 id>/home` 이다. 그 밖은 기본 계정이다
export function accountId(configDir: string | undefined): string {
  return /claude-profiles\/([^/]+)\/home\/?$/.exec(configDir ?? "")?.[1] ?? "claude-system-default"
}

export function pickLimits(input: any, cached: Record<string, Limits> | null, id: string, now: number): Partial<Limits> {
  const own = (raw: any) => (typeof raw?.used_percentage === "number" && typeof raw?.resets_at === "number" ? { used: raw.used_percentage, resetsAt: raw.resets_at * 1000 } : undefined)
  const [weekly, session] = [own(input?.rate_limits?.seven_day), own(input?.rate_limits?.five_hour)]
  const orca = cached?.[id]
  if (!orca || now - orca.updatedAt > STALE_MS) return { weekly, session }
  // Orca 가 5시간 값을 주지 않는 계정이 있어 빈 칸만 Claude Code 의 값으로 채운다
  return { ...orca, weekly: orca.weekly ?? weekly, session: orca.session ?? session }
}

export function render(input: any, limits: Partial<Limits>, counts: Counts | null, now: number): string {
  const cwd = input?.workspace?.current_dir ?? input?.cwd ?? process.cwd()
  const branch = branchOf(cwd)
  const started = counts?.start ?? (typeof input?.cost?.total_duration_ms === "number" ? now - input.cost.total_duration_ms : null)
  const used = input?.context_window?.used_percentage
  const context = typeof used === "number" ? Math.min(100, Math.max(0, Math.round(used))) : null
  const calls = counts ? [["🔧", counts.tools], ["🤖", counts.agents], ["⚡", counts.skills]].filter(([, n]) => n).map(([icon, n]) => `${icon}${n}`) : []
  const usage = (label: string, window: Window | undefined) => {
    if (!window || window.resetsAt <= now) return ""
    const code = level(window.used)
    return `${label}:${bar(window.used, 8, code)}${color(code, `${Math.round(window.used)}%`)}${dim(`(${duration(window.resetsAt - now)})`)}`
  }
  const join = (parts: string[], gap: string) => parts.filter(Boolean).join(gap)
  const pipe = dim(" | ")
  return [
    join([`[${color(36, basename(cwd))}]`, branch ? `branch:${color(36, branch)}` : ""], pipe),
    join(
      [
        input?.model?.display_name ? color(36, `Model: ${input.model.display_name}`) : "",
        input?.effort?.level ? `effort:${input.effort.level}` : "",
        started !== null ? `session:${color(32, `${Math.max(0, Math.floor((now - started) / 60000))}m`)}` : "",
        context !== null ? contextPart(context) : "",
        calls.join(" "),
      ],
      pipe,
    ),
    join([usage("5h", limits.session), usage("wk", limits.weekly), usage("fable", limits.fable)], " "),
    context !== null && context >= CTX_COMPACT ? color(context >= CTX_CRITICAL ? 31 : 33, `[!] ctx ${context}% >= ${CTX_COMPACT}% threshold - run /compact`) : "",
  ]
    .filter(Boolean)
    .join("\n")
}

function save(file: string, value: unknown): void {
  const temp = `${file}.${process.pid}`
  writeFileSync(temp, JSON.stringify(value), { mode: 0o600 })
  renameSync(temp, file)
}

function readCounts(input: any): Counts | null {
  const id = String(input?.session_id ?? "")
  if (typeof input?.transcript_path !== "string" || !/^[\w-]+$/.test(id)) return null
  const file = join(DIR, `calls-${id}.json`)
  let before: Counts | null = null
  try {
    before = JSON.parse(readFileSync(file, "utf8"))
  } catch {
    // 이 세션을 처음 그린다
  }
  try {
    const counts = countCalls(input.transcript_path, before)
    if (counts.offset !== before?.offset) save(file, counts)
    return counts
  } catch {
    return before
  }
}

function age(file: string, now: number): number {
  try {
    return now - statSync(file).mtimeMs
  } catch {
    return Infinity
  }
}

function refresh(): void {
  execFile(process.env.ORCA || "orca", ["account", "list", "--json"], { timeout: 30_000, maxBuffer: 8 << 20 }, (error, stdout) => {
    if (error) return
    try {
      save(CACHE, limitsByAccount(JSON.parse(stdout).result))
    } catch {
      // 다음 갱신이 다시 읽는다
    }
  })
}

function main(): void {
  if (process.argv[2] === "--refresh") return refresh()
  const now = Date.now()
  let input: any = {}
  let cached: Record<string, Limits> | null = null
  try {
    input = JSON.parse(readFileSync(0, "utf8"))
  } catch {
    // 입력이 없어도 폴더와 브랜치는 보인다
  }
  try {
    cached = JSON.parse(readFileSync(CACHE, "utf8"))
  } catch {
    // 첫 실행
  }
  mkdirSync(DIR, { recursive: true, mode: 0o700 })
  console.log(render(input, pickLimits(input, cached, accountId(process.env.CLAUDE_CONFIG_DIR), now), readCounts(input), now))
  if (age(TRIED, now) > REFRESH_MS) {
    writeFileSync(TRIED, "")
    spawn(process.execPath, [fileURLToPath(import.meta.url), "--refresh"], { detached: true, stdio: "ignore" }).unref()
  }
}

if (import.meta.main) main()
