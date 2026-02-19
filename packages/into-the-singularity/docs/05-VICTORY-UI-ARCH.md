# Into the Singularity - Victory, UI & Architecture

## 13. Victory Conditions & Scoring

### 13.1 Game End Triggers

Game end is determined by singularity reached, last player standing, time limit/end year, or (if implemented) unanimous vote. Logic: **`src/lib/server/game/gameEndChecks.ts`** (`applyGameEndChecks`, `getWinnerByNetWorth`, `getSingleNonBankruptCompanyId`, `areAllCompaniesBankrupt`). Singularity flag is set in macro when the milestone is achieved; see **`src/lib/game/techTree/techTree.ts`** and **`src/lib/server/game/GameLoop.ts`**.

### 13.2 Scoring System

**Humanity metrics and company scoring:** **`src/lib/game/types/company.ts`** (`HumanityMetrics`). Final score composition (wealth vs humanity weights) comes from **`src/lib/game/types/game.ts`** (`GameConfiguration.wealthWeight`, `humanityWeight`). Winner resolution and display: **`src/lib/server/game/getWinnerCompanyName.ts`**, **`src/lib/composables/useGameEndState.ts`**.

### 13.3 Bankruptcy

Bankruptcy cause and status are on **`Company`** in **`src/lib/game/types/company.ts`** (`BankruptcyCause`, `status: 'bankrupt'`). Detection and liquidation flow: **`src/lib/server/game/CompanyUpdater.ts`** and related server logic (search for "bankrupt" in **`src/lib/server/`**).

---

## 14. UI/UX Specifications

Screen layout, navigation, and key screens (Dashboard, Budget Allocation, Markets, World/Macro) are implemented in Svelte components under **`src/lib/components/`**. Entry points: **`src/routes/+page.svelte`** (lobby), **`src/routes/game/[gameId]/+page.svelte`** (game view). Layout and pages: **`src/lib/components/`** (e.g. **`DashboardPage.svelte`**, **`AllocatePage.svelte`**, **`MarketsPage.svelte`**, **`WorldPage.svelte`**, **`CompanyPage.svelte`**, **`ResearchPage.svelte`**). Time control and currency toggle are in the top bar / shared layout; charts and macro history: **`src/lib/game/macro/worldCharts.ts`**, **`src/lib/game/macro/macroHistory.ts`**.

---

## 15. Data Models

**Core types:** **`src/lib/game/types/`**:

- **`core.ts`** – `Industry`, `Location`, `StartingTier`, `EndCondition`, `MonetaryStandard`, `PlayerId`
- **`game.ts`** – `GameConfiguration`, `PlayerSetup`, `GameState`, `TimeControl`
- **`company.ts`** – `Company`, `PublicCompanyInfo`, `WeeklyBudget`, `DailyCosts`, `HumanWorkforce`, `HumanityMetrics`, `CompanyTechState`, etc.
- **`macro.ts`** – `MacroState`, macro history types
- **`events.ts`** – `BlackSwanEvent`, `EventEffect`, `EventDuration`, etc.
- **`proposals.ts`** – `Proposal`, `ProposalType`, `ProposalTerms`

Re-export index: **`src/lib/game/types/index.ts`**.

---

## 16. Game Loop

The main simulation loop runs on the server: **`src/lib/server/game/GameLoop.ts`** (`GameLoop`, `processDayTick`). Each tick: events, macro economy, markets, company updates, AI decisions, weekly/yearly processing, date advance, game-end check. Time rate and days to process: **`src/lib/game/time/TimeControl.ts`**. Company update: **`src/lib/server/game/CompanyUpdater.ts`**. Weekly processing: **`src/lib/server/game/WeeklyUpdateProcessor.ts`**. Macro and market updates: **`src/lib/game/macro/macroEconomy.ts`**, **`src/lib/game/market/MarketUpdater.ts`**. Event generation and policy: **`src/lib/server/game/EventGenerator.ts`**, **`src/lib/game/policy/policyQueue.ts`**.

---

## 17. Technical Architecture

**Client:** SvelteKit app under **`src/`** – **`lib/stores/`** (game state, currency display), **`lib/components/`** (layout, pages, charts, modals), **`lib/game/`** (types, constants, formulas), **`lib/client/`** (WebSocket, audio, game view init). **`routes/`** for lobby and game page.

**Server/API:** **`src/routes/api/`** – game create, join, state, tick, proposal, action, etc. **`src/lib/server/`** – **`game/`** (GameLoop, CompanyUpdater, WeeklyUpdateProcessor, gameEndChecks, GameRoom, etc.), **`storage/`** (KV, game records), WebSocket and notifications.

**Multiplayer framework:** Shared WebSocket and Durable Objects live in the **multiplayer-framework** package; Into the Singularity uses it via **`src/lib/websocket-config.ts`** and **`src/lib/server/`** integration.

---

## 18. Implementation Phases

Phases are tracked as design/roadmap only. Current implementation status is in the codebase (e.g. which features exist in **`src/lib/`** and **`src/lib/server/`**). Use the file references above to see what is implemented.
