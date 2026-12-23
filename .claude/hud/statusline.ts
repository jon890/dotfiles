// Claude Code 상태 줄. 폴더, 브랜치, 모델은 색 띠로, 사용량은 얇은 막대로 보인다(사용자 결정 2026-12-24).
//   [폴더 경로 > 브랜치 > 모델 · effort]
//   컨텍스트 ━━━━━━━━━━━━ 42%   5시간 ━━━━━━━━ 20% 1h28m   주간 ...   Fable ...
//   컨텍스트가 80% 이상이거나 Claude Code 새 버전이 있을 때만 셋째 줄에 할 일을 알린다
// 아이콘과 띠의 화살표는 Nerd Font 글자라 `Symbols Nerd Font` 가 설치돼 있어야 보인다.
// 사용률은 Orca 가 계산한 값(`orca account list --json`)을 쓴다(사용자 결정 2026-12-22).
// 상태 줄은 대화가 오갈 때마다 불려서, 그릴 때는 저장한 값만 읽고 5분이 지났으면 뒤에서 `--refresh` 를 띄워 다시 읽는다.
// 저장 파일에는 계정 id 와 퍼센트, 초기화 시각만 둔다. 이메일은 저장하지 않는다.
// 새 버전은 공식 배포 주소에서 한 시간에 한 번 읽는다. Orca 가 자동 업데이트를 꺼 두어(DISABLE_AUTOUPDATER) 직접 올려야 한다.
// Orca 값이 없거나 30분보다 오래됐거나 이 세션의 계정 것이 아니면 Claude Code 가 넘긴 rate_limits 를 쓴다.
import { execFile, spawn } from "node:child_process"
import { mkdirSync, readFileSync, readlinkSync, renameSync, statSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

type Window = { used: number; resetsAt: number }
type Limits = { weekly?: Window; session?: Window; fable?: Window; updatedAt: number }

const REFRESH_MS = 5 * 60 * 1000
const RELEASE_MS = 60 * 60 * 1000
const RELEASE_URL = "https://downloads.claude.ai/claude-code-releases/latest"
const VERSION = /^\d+\.\d+\.\d+$/
const STALE_MS = 30 * 60 * 1000
const CTX_WARN = 70
const CTX_COMPACT = 80
const CTX_CRITICAL = 85
const PATH_MAX = 48
const DIR = process.env.STATUSLINE_DIR || join(tmpdir(), "claude-statusline")
const CACHE = join(DIR, "limits.json")
const RELEASE = join(DIR, "release.json")
const TRIED = join(DIR, "tried")

const RGB = { ink: "26;27;38", fg: "192;202;245", dim: "107;115;148", track: "59;66;97", blue: "122;162;247", cyan: "125;207;255", green: "158;206;106", yellow: "224;175;104", red: "247;118;142" }
type Tone = keyof typeof RGB
const color = (tone: Tone, text: string) => (text ? `\x1b[38;2;${RGB[tone]}m${text}\x1b[0m` : "")
const dim = (text: string) => color("dim", text)
const bold = (tone: Tone, text: string) => (text ? `\x1b[1m${color(tone, text)}` : "")
// 막대 앞의 제목. 남은 시간 같은 보조 값(흐린 회색)보다 먼저 읽히게 굵고 밝게 쓴다
const title = (text: string) => bold("fg", text)
const ICON = { folder: "\uf07b", branch: "\ue0a0", model: "\uf2db", arrow: "\ue0b0", warn: "\uf071", update: "\uf062" }

export function level(percent: number): Tone {
  return percent >= 90 ? "red" : percent >= 70 ? "yellow" : "green"
}

export function duration(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60000))
  const [d, h, m] = [Math.floor(min / 1440), Math.floor((min % 1440) / 60), min % 60]
  return d ? `${d}d${h}h` : `${h}h${m}m`
}

// 홈은 `~` 로 줄이고, 그래도 길면 가운데 폴더를 뺀다
export function shortPath(dir: string, home = homedir()): string {
  const text = dir === home ? "~" : dir.startsWith(`${home}/`) ? `~${dir.slice(home.length)}` : dir
  const parts = text.split("/")
  return text.length > PATH_MAX && parts.length > 4 ? [parts[0], parts[1], "…", ...parts.slice(-2)].join("/") : text
}

function bar(percent: number, width: number, tone: Tone): string {
  const filled = Math.min(width, Math.max(0, Math.round((percent / 100) * width)))
  return color(tone, "━".repeat(filled)) + color("track", "━".repeat(width - filled))
}

type Release = { installed?: string; latest?: string }
type Segment = { back: Tone; text: string }

// 띠마다 배경색을 칠하고, 앞 띠의 색으로 그린 화살표로 다음 띠와 잇는다
function ribbon(segments: Segment[]): string {
  return segments
    .map(({ back, text }, i) => {
      const next = segments[i + 1]
      return `\x1b[48;2;${RGB[back]}m ${text}\x1b[48;2;${RGB[back]}m \x1b[0m${next ? `\x1b[48;2;${RGB[next.back]}m` : ""}${color(back, ICON.arrow)}`
    })
    .join("")
}

const contextTone = (percent: number): Tone => (percent >= CTX_CRITICAL ? "red" : percent >= CTX_WARN ? "yellow" : "green")

function contextPart(percent: number): string {
  const tone = contextTone(percent)
  return `${title("컨텍스트")} ${bar(percent, 12, tone)} ${color(tone, `${percent}%`)}`
}

export function isNewer(latest: unknown, current: unknown): boolean {
  if (typeof latest !== "string" || typeof current !== "string" || !VERSION.test(latest) || !VERSION.test(current)) return false
  const [a, b] = [latest, current].map((version) => version.split(".").map(Number))
  const at = a.findIndex((part, i) => part !== b[i])
  return at >= 0 && a[at] > b[at]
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

export function render(input: any, limits: Partial<Limits>, now: number, release: Release = {}): string {
  const cwd = input?.workspace?.current_dir ?? input?.cwd ?? process.cwd()
  const branch = branchOf(cwd)
  const used = input?.context_window?.used_percentage
  const context = typeof used === "number" ? Math.min(100, Math.max(0, Math.round(used))) : null
  const usage = (label: string, window: Window | undefined) => {
    if (!window || window.resetsAt <= now) return ""
    const tone = level(window.used)
    return `${title(label)} ${bar(window.used, 8, tone)} ${color(tone, `${Math.round(window.used)}%`)} ${dim(duration(window.resetsAt - now))}`
  }
  // effort 는 경고색(노랑, 빨강)과 겹치지 않는 굵은 하늘색으로 강조한다
  const effort = bold("cyan", input?.effort?.level ?? "")
  const model = [input?.model?.display_name ? color("fg", `${ICON.model}  ${input.model.display_name}`) : "", effort].filter(Boolean)
  // 아이콘은 글꼴에 따라 두 칸 폭으로 그려져서 이름과 두 칸 띄운다. 띠 안에서 색을 끝내면 배경도 풀려 구분점에 배경을 다시 준다
  const segments: Segment[] = [{ back: "blue", text: color("ink", `${ICON.folder}  ${shortPath(cwd)}`) }]
  if (branch) segments.push({ back: "green", text: color("ink", `${ICON.branch}  ${branch}`) })
  if (model.length) segments.push({ back: "track", text: model.join(`\x1b[48;2;${RGB.track}m${color("dim", " · ")}\x1b[48;2;${RGB.track}m`) })
  const usages = [context !== null ? contextPart(context) : "", usage("5시간", limits.session), usage("주간", limits.weekly), usage("Fable", limits.fable)].filter(Boolean)
  const notices = [
    context !== null && context >= CTX_COMPACT ? bold(contextTone(context), `${ICON.warn}  컨텍스트가 ${context}% 찼습니다. /compact 로 압축하세요`) : "",
    isNewer(release.latest, release.installed) ? bold("cyan", `${ICON.update}  Claude Code ${release.latest} 이 나왔습니다(지금 ${release.installed}). claude update 를 실행하세요`) : "",
  ].filter(Boolean)
  return [ribbon(segments), usages.join("   "), notices.join("   ")].filter(Boolean).join("\n")
}

function save(file: string, value: unknown): void {
  const temp = `${file}.${process.pid}`
  writeFileSync(temp, JSON.stringify(value), { mode: 0o600 })
  renameSync(temp, file)
}

function age(file: string, now: number): number {
  try {
    return now - statSync(file).mtimeMs
  } catch {
    return Infinity
  }
}

// 설치된 버전은 실행 파일 링크가 가리키는 이름이다. 링크가 아니면 이 세션이 실행 중인 버전을 쓴다
function readRelease(input: any): Release {
  const release: Release = { installed: input?.version }
  try {
    const name = basename(readlinkSync(join(homedir(), ".local/bin/claude")))
    if (VERSION.test(name)) release.installed = name
  } catch {
    // 다른 방법으로 설치했다
  }
  try {
    release.latest = JSON.parse(readFileSync(RELEASE, "utf8")).latest
  } catch {
    // 아직 읽지 않았다
  }
  return release
}

async function refreshRelease(): Promise<void> {
  if (age(RELEASE, Date.now()) < RELEASE_MS) return
  try {
    const response = await fetch(RELEASE_URL, { signal: AbortSignal.timeout(10_000) })
    const latest = (await response.text()).trim()
    if (response.ok && VERSION.test(latest)) save(RELEASE, { latest })
  } catch {
    // 다음 갱신이 다시 읽는다
  }
}

function refresh(): void {
  void refreshRelease()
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
  console.log(render(input, pickLimits(input, cached, accountId(process.env.CLAUDE_CONFIG_DIR), now), now, readRelease(input)))
  if (age(TRIED, now) > REFRESH_MS) {
    writeFileSync(TRIED, "")
    spawn(process.execPath, [fileURLToPath(import.meta.url), "--refresh"], { detached: true, stdio: "ignore" }).unref()
  }
}

if (import.meta.main) main()
