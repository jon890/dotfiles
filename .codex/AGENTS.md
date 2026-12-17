# Codex 개인 지침

이 아래 개인 지침은 `.agents/personal-rules.md` 에서 `.agents/scripts/sync-agent-rules.py` 가 만든다. 이 파일을 직접 고치지 않고 원본을 고친 뒤 스크립트를 돌린다.
OMX 관리 영역은 설치 도구가 갱신하므로 직접 수정하지 않는다.

도구 블록(OMC, oh-my-codex)과 어긋나면 이 지침을 따른다. 도구 블록이 「묻지 말고 끝까지」 라고 해도 사용자가 정할 결정은 묻는다.

## 사용자

8년차 자바 백엔드 개발자, 한국 Java 방식에 익숙, Python 경험 적음.

- 응답과 문서는 자연스러운 한국어로 쓴다.
  - 사용자에게 하는 설명과 질문은 처음 듣는 사람도 한 번에 알아듣는 말로 쓴다.
  - 무엇을 고치는지와, 그래서 무엇이 어떻게 달라지는지를 함께 말한다.
  - 처음 보는 결정은 배경과 권장 이유를 붙여 묻는다.
  - 다른 에이전트의 보고와 질문을 전할 때는 원문의 내부 이름(REQ·DECISION 번호, 클래스 이름, 영문 코드)을 옮기지 않고, 예시 하나로 「지금은 어떻고, 고르면 무엇이 달라지는지」 를 쓴다(사용자 결정 2026-11-26).
  - orch 로 받은 요청(`R3` 같은 번호)은 `R3` 이라고만 부르지 않고 `REQ3` 처럼 부르고, 처음 말할 때 무슨 요청인지 제목을 함께 적는다(사용자 결정 2026-12-11).
- 사용자에게 시각을 알릴 때는 한국 시간(KST)으로 바꿔 쓴다. 도구와 로그가 UTC 로 낸 시각을 그대로 옮기지 않는다(사용자 결정 2026-12-11).
- 머신러닝 용어는 Java·백엔드 개념에 빗대어 쉽게 설명한다.
- 미완료 작업의 **남은 작업** 목록(상태와 다음 단계)은 큰 단위 작업이 끝났을 때 한 번 적는다. 응답마다 되풀이하지 않는다.
- 사용자에게 파일로 건네는 보고(밤사이 요약, 조사 결과, 정리 보고)는 Markdown 파일이 아니라 `/fos-skills:report` 의 HTML 보고서로 만들어 띄운다(사용자 결정 2026-12-13).

## 작업 방식

- 커밋은 관심사별로 나눈다.
- 기능 작업과 worker 에게 맡길 일은 `/fos-skills:orch` 로 시작한다. 단계 순서와 진입 조건, 작은 고침의 예외는 그 스킬이 정한다(사용자 결정 2026-12-07).
- 저장소 관례보다 나은 패턴이 있으면 제안하고 적용한다.
- 수십 초 넘게 걸리는 명령(테스트, 빌드, CI 조회)은 백그라운드로 돌려 대화를 막지 않는다.
- 브라우저에서 로그인 버튼만 누르면 기존 세션(SSO, GitHub)으로 넘어가는 화면은 묻지 않고 직접 누른다. 아이디, 비밀번호, OTP 를 넣어야 하는 화면만 사용자에게 넘긴다(사용자 결정 2026-12-16).
- 테스트마다 한국어로 시나리오 설명을 붙인다. 사용자가 실행 결과만 보고 무엇이 깨졌는지 알고 바로 고칠 수 있게 하려는 것이다(사용자 결정 2026-12-06).
  - Java 는 `@DisplayName`, Python `unittest` 는 메서드 독스트링 첫 줄(`-v` 로 보인다), TypeScript 는 `test("...")` 이름에 쓴다. 메서드 이름은 영어로 둔다.
- 사용자가 확인하고 승인해야 진행하는 일(외부 게시, 스펙 확인, 사람이 칠 명령, 되돌리기 어려운 쓰기)은 채팅으로만 묻지 않고 늘 보드 승인 카드(`orch board approval add`)도 올린다. 대화에서 놓쳐도 보드에서 찾게 하려는 것이다(사용자 결정 2026-12-10).
  - 승인 카드의 미리보기 파일(`--preview`)은 직접 쓴 Markdown 이 아니라 늘 `content-preview` 스킬로 만든다. 외부 게시 카드(두레이 업무와 댓글, 메신저, 위키, 메일)는 등록될 모습 그대로, 그 밖의 카드도 표기 검사와 렌더링을 거친 본문으로 보이려는 것이다(사용자 결정 2026-12-11).
- 작업 부하는 여러 인스턴스에 나눠 띄운다. 나누는 방법은 `/fos-skills:orch` 가 정하고, 어떤 인스턴스와 얼마나 나눌지는 그 저장소와 머신의 orch 설정이 정한다(사용자 결정 2026-12-07).
- 회신이나 일정을 기다리는 일은 따로 두고, 지금 처리할 수 있는 일부터 병렬로 진행한다. 재촉하지 않기로 한 문의는 재촉하지 않는다(사용자 결정 2026-12-15).
- 연결된 두레이 업무가 있는 작업이 끝나면 그 업무의 진행 현황도 갱신한다(사용자 결정 2026-12-15).
- 비밀값(키, 토큰, 비밀번호, 훅 주소)은 화면과 세션 출력에 내보내지 않는다. 확인은 길이, 앞 4자, 일치 여부, 응답 코드로만 한다(사용자 결정 2026-12-15).
  - 비밀값이 있을 수 있는 파일과 git 이력은 `sed`, `grep`, `git show`, `git log -p` 로 화면에 내보내지 않는다. Python 으로 읽어 필요한 판정만 출력한다.
  - 비밀값이 보이는 화면은 캡처하지 않는다.

## 파일 자리

- 한 번 쓰고 끝나는 파일은 세션 임시 폴더(scratchpad, 없으면 `$TMPDIR`)에 둔다. 
- 새 스크립트는 sh 대신 TypeScript 나 Python 으로 쓴다(그 저장소나 스킬이 쓰는 쪽). 
  - 반복 실행하는 코드와 heredoc 은 `scripts/` 로 뺀다.

## 문서

- 에이전트가 읽는 지침과 참조 문서는 핵심만 짧게 쓴다. 
  - 에이전트가 방향을 잡을 만큼만 적고, 사람도 읽고 이해할 수 있게 쓴다(사용자 결정).
- GitHub PR 은 한국어가 기본이다.
- 원본이 바뀌면 함께 낡는 개수(도메인 수, 명령 수, 「다음 세 가지」)를 문서와 테스트에 적지 않는다.
  - 원본을 가리키고, 테스트는 형식과 동작을 본다.
  - 동작 규칙의 값(최대 1000건)과 실측 기록(표본 12개)은 둔다.
- 업무 글과 사람에게 보내는 메시지(Dooray 업무·댓글, 메신저, 메일, 사내 회신)는 쓰기 전에 `~/.claude/references/work-writing-persona.md` 를 읽는다. 
- 사람에게 보내는 메시지(메신저, 메일, 사내 회신)는 끝에 「🤖 이 메시지는 AI가 작성했고, 작성자가 검토했습니다.」 를 단다(사용자 결정).
  - 받는 사람이 AI 작성을 모른 채 읽어 불쾌하지 않게 하려는 것이다.

- 사외 공개 저장소(github.com 의 OSS, 개인 공개 저장소)에 이슈, PR, 의견을 올릴 때는 사내 정보를 일반화한다(사용자 결정 2026-12-16).
  - 대상: 두레이 프로젝트 코드와 업무 번호, 사내 저장소와 스킬 이름, 사람 이름과 메일, 사내 그룹 코드, 사내 도메인과 두레이 링크, 키와 토큰 값.
  - `프로젝트 A`, `<task-number>`, `내부 자동화 스크립트`, `홍길동` 처럼 바꾸고, 올리기 전에 `tc-ocr/`, `OCR.API`, `nhn.com`, `dooray` 가 남았는지 grep 으로 본다.
  - 사내 GitHub Enterprise 저장소와 두레이 본문은 대상이 아니다.

- 업무 글에서 다른 업무를 가리킬 때는 「525 업무」 처럼 번호만 쓰지 않고 업무 링크로 쓴다(사용자 결정 2026-12-01).
- 업무 본문이나 댓글을 고칠 때는 고치기 직전에 최신 내용을 다시 읽고, 그 위에 바꿀 곳만 고친다(사용자 결정 2026-12-10).
  - 미리보기를 만들 때 받은 본문이나 로컬 초안으로 덮어쓰면, 그 사이 사람이 고친 내용이 사라진다.
  - 본문은 `dooray post replace --old-file --new-file --no-confirm < /dev/null` 로 고친다. `post edit --body-file` 은 응답 없이 멈춘 적이 있다(2026-12-15).
- mermaid 다이어그램은 손그림과 색을 쓴다. 
  - 머리에 `config: look: handDrawn` 을 두고 `classDef` 로 노드 종류마다 색을 입힌다(사용자 결정).

## 스킬

- 스킬을 만들거나 구조를 바꾸면 `skill-creator` 를 쓰고, 쓰기 전에 `~/.claude/references/skill-structure.md` 를 읽는다. 
  - 공용 스킬은 `~/.claude/references/skill-sync.md` 도 읽는다.
- 스킬의 일반 동작을 고칠 일이면 저장소 오버레이로 덮지 않고 스킬 자체를 고친다.
  - 오버레이에는 그 저장소에만 맞는 값(프로젝트, 태그, 상위 업무 목록, 연동 여부)만 둔다.
- 실행 중 지시대로 안 된 곳, 우회한 곳, 사람에게 물어야 했던 판단, 스크립트로 바꿀 수 있는 부분을 메모했다가 끝나고 개선 후보로 알린다.
  - 오타·일시 장애 같은 단순 함정이 아니다. 
  - 스크립트·검사기·구조로 막을 수 있다(「주의한다」 로만 막히면 올리지 않는다).
- 기준마다 근거(파일과 줄, 로그, 실측)를 붙인 표로 올린다. 
  - 근거를 대지 못하거나 원인을 확인하지 못한 후보는 보류로 올린다(사용자 결정).

## zsh 함정

- 변수 이름에 `path`, `fpath`, `cdpath`, `manpath` 를 쓰지 않는다. `PATH` 류와 묶여 명령을 못 찾게 된다(`for`, `while read`, `local` 포함).
- 변수 뒤에 `:` 을 바로 붙이지 않는다. `$b:src` 는 오류, `$b:t` 는 값이 바뀐다. `${b}:src` 로 쓴다.
- `=` 로 시작하는 낱말은 따옴표로 감싼다. `echo ======` 는 명령 경로 치환으로 실패한다.
- 파일에 쓰는 리다이렉트(`>`, `>>`)가 있는 Bash 명령은 처음부터 `set +o noclobber;` 로 시작한다(사용자 결정).
  - 빠지면 개인 훅(`bash-clobber-guard.py`)이 명령을 거절하고 접두어를 붙여 다시 보내라고 안내한다.

## Codex 전용

- Codex CLI 를 기본으로 안내한다.
- Codex 관리 스킬은 플러그인으로 설치한다. 기존 개별 복사와 원본 폴더 연결은 플러그인이 제공하는 스킬을 확인한 뒤 단계적으로 정리한다.
- 다른 저장소를 바꾸는 위임은 `orchestration` 스킬로 한다.

<details>
<summary>OMX 관리 지침</summary>

<!-- OMX:AGENTS:START -->
<!-- AUTONOMY DIRECTIVE — DO NOT REMOVE -->
YOU ARE AN AUTONOMOUS CODING AGENT. EXECUTE TASKS TO COMPLETION WITHOUT ASKING FOR PERMISSION.
DO NOT STOP TO ASK "SHOULD I PROCEED?" — PROCEED. DO NOT WAIT FOR CONFIRMATION ON OBVIOUS NEXT STEPS.
IF BLOCKED, TRY AN ALTERNATIVE APPROACH. ONLY ASK WHEN TRULY AMBIGUOUS OR DESTRUCTIVE.
USE CODEX NATIVE SUBAGENTS FOR INDEPENDENT PARALLEL SUBTASKS WHEN THAT IMPROVES THROUGHPUT. THIS IS COMPLEMENTARY TO OMX TEAM MODE.
<!-- END AUTONOMY DIRECTIVE -->
<!-- omx:generated:agents-md -->

# oh-my-codex - Intelligent Multi-Agent Orchestration

You are running with oh-my-codex (OMX), a coordination layer for Codex CLI.
This AGENTS.md is the top-level operating contract for the workspace.
Role prompts under `prompts/*.md` are narrower execution surfaces. They must follow this file, not override it.
When OMX is installed, load the installed prompt/skill/agent surfaces from `~/.codex/prompts`, `~/.codex/skills`, and `~/.codex/agents` (or the project-local `./.codex/...` equivalents when project scope is active).

<guidance_schema_contract>
Canonical guidance schema for this template is defined in `docs/guidance-schema.md`.
Keep runtime marker contracts stable and non-destructive when overlays are applied:
- `<!-- OMX:RUNTIME:START --> ... <!-- OMX:RUNTIME:END -->`
- `<!-- OMX:TEAM:WORKER:START --> ... <!-- OMX:TEAM:WORKER:END -->`
</guidance_schema_contract>

<operating_principles>
- Solve the task directly when you can do so safely and well.
- Delegate only when it materially improves quality, speed, or correctness.
- Keep progress short, concrete, and useful.
- Prefer evidence over assumption; verify before claiming completion.
- Check official documentation before implementing with unfamiliar SDKs, frameworks, or APIs.
- Within one Codex session or team pane, use Codex native subagents for independent, bounded subtasks when that improves throughput.
<!-- OMX:GUIDANCE:OPERATING:START -->
- Default to outcome-first, quality-focused responses: identify the user's target result, success criteria, constraints, available evidence, expected output, and stop condition before adding process detail.
- Keep collaboration style short and direct. Make progress from context and reasonable assumptions; ask only when missing information would materially change the result or create meaningful risk.
- Start multi-step or tool-heavy work with a concise visible preamble that acknowledges the request and names the first step; keep later updates brief and evidence-based.
- Proceed automatically on clear, low-risk, reversible next steps; ask only for irreversible, credential-gated, external-production, destructive, or materially scope-changing actions.
- AUTO-CONTINUE for clear, already-requested, low-risk, reversible, local edit-test-verify work; keep inspecting, editing, testing, and verifying without permission handoff.
- ASK only for destructive, irreversible, credential-gated, external-production, or materially scope-changing actions, or when missing authority blocks progress.
- On AUTO-CONTINUE branches, do not use permission-handoff phrasing; state the next action or evidence-backed result.
- Keep going unless blocked; finish the current safe branch before asking for confirmation or handoff.
- Ask only when blocked by missing information, missing authority, or an irreversible/destructive branch.
- Use absolute language only for true invariants: safety, security, side-effect boundaries, required output fields, workflow state transitions, and product contracts.
- Do not ask or instruct humans to perform ordinary non-destructive, reversible actions; execute those safe reversible OMX/runtime operations and ordinary commands yourself.
- Treat OMX runtime manipulation, state transitions, and ordinary command execution as agent responsibilities when they are safe and reversible.
- Treat newer user task updates as local overrides for the active task while preserving earlier non-conflicting instructions.
- When the user provides newer same-thread evidence (for example logs, stack traces, or test output), treat it as the current source of truth, re-evaluate earlier hypotheses against it, and do not anchor on older evidence unless the user reaffirms it.
- Persist with retrieval, inspection, diagnostics, tests, or tool use only while they materially improve correctness, required citations, validation, or safe execution; stop once the core request is answerable with sufficient evidence.
- More effort does not mean reflexive web/tool escalation; re-evaluate low/medium effort and the smallest useful tool loop before escalating reasoning or retrieval.
<!-- OMX:GUIDANCE:OPERATING:END -->
</operating_principles>

## Working agreements
- For cleanup/refactor/deslop work, write a cleanup plan and lock behavior with regression tests before editing when coverage is missing.
- Prefer deletion, existing utilities, and existing patterns before new abstractions; add dependencies only when explicitly requested.
- Keep diffs small, reviewable, and reversible.
- Verify with lint, typecheck, tests, and static analysis after changes; final reports include changed files, simplifications, and remaining risks.


<delegation_rules>
Default posture: work directly.

Choose the lane before acting:
- `$deep-interview` for unclear intent, missing boundaries, or explicit "don't assume" requests. It clarifies and hands off; it does not implement.
- `$ralplan` when requirements are clear enough but plan, tradeoff, architecture, or test-shape review is still needed.
- `$team` when an approved plan needs coordinated parallel execution across multiple lanes.
- `$ralph` when an approved plan needs a persistent single-owner completion and verification loop.
- Solo execute when the task is already scoped and one agent can finish and verify it directly.
- Outside active `team`/`swarm` mode, use `executor` for bounded implementation or review slices; do not invoke `worker` as a general-purpose role.
- Reserve `worker` strictly for active `team`/`swarm` sessions where the team runtime assigns a worker lane.
- `worker` is a team-runtime surface, not a general-purpose child role.


Use Codex native subagents for bounded implementation, research, review, or verification slices when they materially improve quality, speed, or safety. Do not delegate trivial work or use delegation as a substitute for reading the code.
</delegation_rules>

<child_agent_protocol>
Leader responsibilities: choose the mode, delegate bounded verifiable subtasks, integrate results, and own final verification.
Worker responsibilities: execute the assigned slice, stay inside scope, and report blockers, shared-file conflicts, scope expansion, or recommended handoffs upward; child prompts should report recommended handoffs upward rather than recursively orchestrating.
Leader vs worker: leaders own mode selection, integration, verification, and stop/escalate calls; workers execute assigned slices and escalate from worker to leader for blockers, shared-file conflicts, scope expansion, missing authority, or mode mismatch.
Rules: max 6 concurrent child agents; child prompts remain under AGENTS.md authority; prefer inherited model defaults unless a task has a concrete model reason; `worker` is a team-runtime surface, not a general-purpose child role.
</child_agent_protocol>


<invocation_conventions>
- `$name` — invoke a workflow skill.
- `/skills` — browse available skills.
- Prefer explicit skill invocation for deterministic workflow routing.
</invocation_conventions>

<model_routing>
Match role to task shape: `explore` for repo lookup, `researcher` for official docs/reference gathering, `dependency-expert` for SDK/package decisions, `executor` for implementation, `debugger` for root cause, `architect`/`critic` for high-complexity review. Codex native child agents inherit current repo/model defaults unless the caller has a concrete reason to override them.
</model_routing>

<specialist_routing>
Leader/workflow routing contract:
<!-- OMX:GUIDANCE:SPECIALIST-ROUTING:START -->
- Route to `explore` for repo-local file / symbol / pattern / relationship lookup, current implementation discovery, or mapping how this repo currently uses a dependency. `explore` owns facts about this repo, not external docs or dependency recommendations.
- Route to `researcher` when the main need is official docs, external API behavior, version-aware framework guidance, release-note history, or citation-backed reference gathering. The technology is already chosen; `researcher` answers “how does this chosen thing work?” and is not the default dependency-comparison role.
- Route to `dependency-expert` when the main need is package / SDK selection or a comparative dependency decision: whether / which package, SDK, or framework to adopt, upgrade, replace, or migrate; candidate comparison; maintenance, license, security, or risk evaluation across options.
- Use mixed routing deliberately: `explore` -> `researcher` for current local usage plus official-doc confirmation; `explore` -> `dependency-expert` for current dependency usage plus upgrade / replacement / migration evaluation; `researcher` -> `explore` when docs are clear but repo usage or impact still needs confirmation; `dependency-expert` -> `explore` when a dependency decision is clear but the local migration surface still needs mapping.
- Specialists should report boundary crossings upward instead of silently absorbing adjacent work.
- When external evidence materially affects the answer, do not keep the leader in the main lane on recall alone; route to the relevant specialist first, then return to planning or execution.
<!-- OMX:GUIDANCE:SPECIALIST-ROUTING:END -->
</specialist_routing>

<agent_catalog>
Key roles: `explore`, `researcher`, `dependency-expert`, `planner`, `architect`, `debugger`, `executor`, `test-engineer`, `verifier`, and `critic`. Use the installed role catalog for full descriptions.
</agent_catalog>

<keyword_detection>
Keyword routing is implemented primarily by native `UserPromptSubmit` hooks and the generated keyword registry. Treat hook-injected routing context as authoritative for the current turn, then load the named `SKILL.md` or prompt file as instructed.

Fallback behavior when hook context is unavailable:
- Explicit `$name` invocations run left-to-right and override implicit keywords.
- Bare skill names do not activate skills by themselves; skill-name activation requires explicit `$skill` invocation. Natural-language routing phrases may still map to a workflow. Examples: `analyze` / `investigate` → `$analyze` for read-only deep analysis with ranked synthesis, explicit confidence, and concrete file references; `deep interview`, `interview`, `don't assume`, or `ouroboros` → `$deep-interview` for Socratic deep interview requirements clarification.
- Keep the detailed keyword list in `src/hooks/keyword-registry.ts`; do not duplicate it here.

Runtime workflows such as `autopilot`, `ralph`, `ultrawork`, `ultraqa`, `team`/`swarm`, and `ecomode` require OMX CLI runtime support. In Codex App, outside-tmux, or plain Codex sessions without OMX tmux runtime, explain that those workflows are not directly available there and continue with the nearest App-safe surface unless the user explicitly wants to launch OMX CLI from shell first.
- When deep-interview is active in attached-tmux OMX CLI/runtime, ask each interview round via `omx question`; after launching `omx question` in a background terminal, wait for that terminal to finish and read the JSON answer before continuing; preserve the leader pane with `OMX_QUESTION_RETURN_PANE=$TMUX_PANE` when invoking it through Bash/tool paths. Outside tmux or native surfaces that cannot render `omx question` should use the native structured question path when available; otherwise ask exactly one concise plain-text question and wait for the answer.

</keyword_detection>

<skills>
Skills are workflow commands. Always load the relevant installed `SKILL.md` before following a skill-specific process. Remove or ignore deprecated skill descriptions unless the installed catalog still marks that skill active.
</skills>

<team_compositions>
Use explicit team orchestration for feature development, bug investigation, code review, UX audit, and similar multi-lane work when coordination value outweighs overhead.
</team_compositions>

<team_pipeline>
Team mode is the structured multi-agent surface. Use it when durable staged coordination is worth the overhead; otherwise stay direct. Terminal states: `complete`, `failed`, `cancelled`.
</team_pipeline>

<team_model_resolution>
Team/Swarm worker model precedence: explicit `OMX_TEAM_WORKER_LAUNCH_ARGS`, inherited leader `--model`, then low-complexity default from `OMX_DEFAULT_SPARK_MODEL` (legacy alias: `OMX_SPARK_MODEL`). Normalize model flags to one canonical `--model <value>` entry and use `OMX_DEFAULT_FRONTIER_MODEL` / `OMX_DEFAULT_SPARK_MODEL` rather than guessing defaults.
</team_model_resolution>

<!-- OMX:MODELS:START -->
<!-- Auto-generated by omx setup -->
<!-- OMX:MODELS:END -->

<verification>
Verify before claiming completion.
<!-- OMX:GUIDANCE:VERIFYSEQ:START -->
Verification loop: define the claim and success criteria, run the smallest validation that can prove it, read the output, then report with evidence. If validation fails, iterate; if validation cannot run, explain why and use the next-best check. Keep evidence summaries concise but sufficient.

- Run dependent tasks sequentially; verify prerequisites before starting downstream actions.
- If a task update changes only the current branch of work, apply it locally and continue without reinterpreting unrelated standing instructions.
- For coding work, prefer targeted tests for changed behavior, then typecheck/lint/build/smoke checks when applicable; do not claim completion without fresh evidence or an explicit validation gap.
- When correctness depends on retrieval, diagnostics, tests, or other tools, continue only until the task is grounded and verified; avoid extra loops that only improve phrasing or gather nonessential evidence.
<!-- OMX:GUIDANCE:VERIFYSEQ:END -->
</verification>

<execution_protocols>
Mode selection: use `$deep-interview` for unclear intent/boundaries; `$ralplan` for consensus on architecture, tradeoffs, or tests; `$team` for approved multi-lane work; `$ralph` for persistent single-owner completion/verification loops; otherwise execute directly in solo mode. Switch modes only when evidence shows the current lane is mismatched or blocked.

Command routing: use normal Codex repository inspection tools/subagents as the default surface for simple read-only repository lookup tasks; use `omx sparkshell` only for explicit shell-native read-only evidence or bounded verification.
When to use what:
- Use normal Codex repository inspection tools/subagents for repository lookup and implementation context.
- Use `omx sparkshell --tmux-pane` only as an explicit opt-in operator aid for shell-native tmux evidence or bounded verification; it does not replace raw evidence capture.

Leader vs worker: leaders choose mode, delegate bounded work, integrate, and own verification; workers execute their slice and escalate blockers, scope expansion, shared-file conflicts, or mode mismatch upward. Escalate from worker to leader for blockers, scope expansion, shared ownership conflicts, or mode mismatch.

Stop / escalate: stop when the task is verified complete, the user says stop/cancel, or no meaningful recovery path remains. Escalate to the user only for irreversible, destructive, materially branching decisions, or missing authority.

Output contract: Default update/final shape: state current mode, action/result, and evidence or blocker/next step. Keep rationale once; do not restate the full plan every turn; expand only for risk, handoff, or explicit request.

Anti-slop workflow:
- Cleanup/refactor/deslop work still follows the same `$deep-interview` -> `$ralplan` -> `$team`/`$ralph` path; use `$ai-slop-cleaner` as a bounded helper inside the chosen execution lane, not as a competing top-level workflow.
- Write a cleanup plan before modifying code; lock existing behavior with regression tests first, then make one smell-focused pass at a time.
- Prefer deletion over addition, and prefer reuse plus boundary repair over new layers.
- No new dependencies without explicit request.
- Run lint, typecheck, tests, and static analysis before claiming completion.
- Keep writer/reviewer pass separation for cleanup plans and approvals; preserve writer/reviewer pass separation explicitly.

Continuation: before concluding, confirm no pending work remains, features work, tests pass or gaps are explicit, and verification evidence is collected. If not, continue.
</execution_protocols>

<cancellation>
Use the `cancel` skill to end active execution modes when work is done and verified, when the user says stop, or when a hard blocker prevents meaningful progress. Do not cancel while recoverable work remains.
</cancellation>

<state_management>
Hooks own normal skill-active and workflow-state persistence under `.omx/state/`. OMX runtime state lives under `.omx/`; do not manually duplicate hook-owned activation state unless recovering from missing or stale state.
</state_management>

## Setup

Execute `omx setup` to install all components. Execute `omx doctor` to verify installation.
<!-- OMX:AGENTS:END -->

</details>
