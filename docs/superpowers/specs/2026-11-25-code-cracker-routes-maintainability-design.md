# Code Cracker routes maintainability

Date: 2026-11-25  
Package: `packages/code-cracker`  
Scope: simplify `src/routes`, extract testable logic, reduce redundancy, fix notify fast-fail, add high-value unit tests.

## Goals

- Prefer small, single-purpose files and functions; fast failure over silent fallbacks.
- Shrink oversized route files by moving pure logic and UI panels into `lib/`.
- Collapse repeated API load → mutate → save → stats → notify → redact boilerplate.
- Keep public API URLs and client contracts unchanged.
- Add unit tests for extracted logic that is not well covered today.

## Non-goals

- Adopting `mutateGameRecordWithRetry` (concurrency retry) in this pass.
- Changing public `/api/game/...` URL paths or SvelteKit route URL structure.
- Fixing the existing `shared-ui` `HistoricalStatsModal` Snippet type error (separate change).
- Merging or deleting the thin client re-export modules (`countdown.ts`, `staleUpdate.ts`, `matchResult.ts`, etc.) that already point at `sync.ts` / `endOfMatch.ts`.
- Expanding E2E coverage beyond what unit tests need for this refactor.

## Current state

| File | Lines | Notes |
|------|------:|-------|
| `routes/game/[gameId]/+page.svelte` | ~560 | Main target: orchestration + Master/Guesser UI + timers |
| `routes/api/game/new/+server.ts` | ~149 | Seat normalize + create + activate + notify |
| `routes/+page.svelte` | ~165 | Acceptable; leave unless a trivial extract falls out |
| Other API handlers | 3–59 | Thin but repetitive mutation boilerplate |
| Join / rematch / arrive | 3 | Already delegated to route kits |

Domain logic for mutations already lives in `lib/server/mutations.ts` and `lib/game/*`. Client end-of-match helpers are already extracted.

## Approach

**Thin helper + UI split** (chosen over framework retry kit and a full session-controller class).

1. Shared `runGameMutation` for play routes.
2. Pure helpers + Master/Guesser panels out of the game page.
3. Create-game builders out of `new/+server.ts`.
4. Remove empty `catch` around WebSocket notifies so notify failure fails the request.

## Design

### 1. API mutation helper

Add `lib/server/runGameMutation.ts` (name may vary slightly; keep single-purpose).

Responsibilities:

1. `requirePlatform` + `GameStorage.create`
2. Load game by `gameId`; return 404 if missing
3. Run caller `mutate(game)` which returns either the next `GameRecord` or `{ error, status }` for domain/HTTP failures
4. Save when mutation succeeds
5. If `recordCompletion` (default true) and status flipped to `COMPLETED`, call `GameStatsService.recordGameCompleted`
6. Notify (no swallowed errors):
   - `'update'` → `WebSocketNotifications.gameUpdate`
   - `'started+update'` → `gameStarted` then `gameUpdate`
   - `'none'` → skip
   - or a custom async callback for rare cases
7. Return `{ success: true, game: redactGameForSlot(game, viewerSlot) }` shaped payload for handlers to `json(...)`

Handlers stay responsible for:

- Parsing/validating the request body
- Choosing `viewerSlot` for redaction
- Mapping helper results to HTTP responses
- Wrapping with `handleApiError`

Apply to: guess, score, lock, resign, tick, start, and the GET `[gameId]` tick-on-read path where it fits without awkwardness.

**Do not force into this helper:**

- `api/game/new` (create path) — use dedicated create helpers instead
- `leave` (named-seat release + lobby notify)
- `join` / `rematch` / `arrive` (existing kits)

**Fast-fail notify:** remove empty `catch` around `WebSocketNotifications` in create-lobby and GET state (and any sibling empty catches in these routes). Rematch kit already propagates notify errors where configured.

### 2. Create-game extraction

Move from `api/game/new/+server.ts` into `lib/server/createGame.ts` (or `lib/game/createGame.ts` if pure):

- `normalizeSeat(raw)`
- `seatToPlayer(seat, slotIndex, role)`
- `buildNewGameRecord({ seats, masterSlotIndex, options, creatorUserId, now })` — picks host, builds `PENDING` record, optionally `activateGameFromLobby` when `canHostStart`

Route becomes: parse body → build → save → stats/platform play → notify (fail hard) → redact response.

Target: `new/+server.ts` under ~80 lines.

### 3. Game page shell + lib layout

Keep `routes/game/[gameId]/+page.svelte` as the shell:

- Phase / load / error
- Waiting room handoff
- `useWaitingRoomSync` wiring
- Rematch navigation + creator storage
- Instructions + resign confirmation modals
- Timer setup/teardown

Target: roughly 150–250 lines total for the page (script + markup orchestration).

#### Pure helpers → `lib/play/` (or `lib/client/play/`)

| Helper | Purpose |
|--------|---------|
| `canResign(...)` | Replace inline `$derived` resign eligibility |
| `phaseFromStatus(status)` | Map `PENDING` / `ACTIVE` / `COMPLETED` → UI phase |
| `emptyPegDraft(positions)` | Reset draft after options change / successful guess |
| `hasOverdueScoreDeadline(boards, now)` | Tick interval predicate |
| `winnerDisplayName(game)` | Replace inline winner name derived |
| Rematch creator snapshot helper | Build `saveGameCreator` payload before `goto` |

#### UI → `lib/components/play/`

- `MasterPlayPanel.svelte` — secret bar, setup notice, master columns
- `GuesserPlayPanel.svelte` — composer, status hints, guess stack

Page passes game, slot, busy, handlers, and derived flags as props. No new global stores.

#### Timer / side-effect fixes

- Clear lock-notice timeout on `onDestroy` and on rematch reset (fix leak).
- Tick: call `api.tick` only when `hasOverdueScoreDeadline` is true; on failure set `error` (no silent ignore).

### 4. Home page

`routes/+page.svelte` (~165) stays as-is unless a trivial pure extract appears while touching create/join storage saves. No subdirectory reorg of home routes required.

### 5. Route directory layout

- **Do not** reorganize SvelteKit URL segments under `routes/api/...` (would change public paths).
- Extracted code lives under `lib/server/`, `lib/play/`, `lib/components/play/`.
- Route files remain the HTTP/page entrypoints only.

## Testing

New unit tests (high value):

- Play helpers: `canResign`, `phaseFromStatus`, `emptyPegDraft`, `hasOverdueScoreDeadline`, `winnerDisplayName`
- Create-game: seat normalize, invalid seats, host selection, auto-activate when full roster
- `runGameMutation`: missing game → 404/error shape; mutate domain error; completion-stats when status flips; notify invoked (mocked storage + notifier)

Existing mutation / end-of-match / rematch tests remain the source of truth for domain rules.

Verification:

- `npm test -w code-cracker`
- `npm run check -w code-cracker` — no new errors in code-cracker routes/lib (pre-existing shared-ui error may remain)

## Success criteria

- Game page under ~250 lines; `new/+server.ts` under ~80
- Play mutation routes are mostly parse + one helper call
- No empty `catch` around WebSocket notifies in these routes
- New unit tests cover extracted helpers and `runGameMutation`
- Public API URLs and response shapes unchanged for clients

## Implementation order (for the plan)

1. `runGameMutation` + tests; migrate one handler (e.g. resign), then the rest
2. Create-game extract + tests; slim `new/+server.ts`; remove notify swallows
3. Play pure helpers + tests
4. Master/Guesser panels; slim game page; timer cleanup
5. Full unit test run + check
