# Simulation system model (implementation)

**Audience:** developers extending or debugging Into the Singularity.

**Purpose:** Phase 0 of a systems-thinking documentation pass: stocks, flows, tick order, feedback loops, where randomness lives, and invariants contributors should preserve.

**Companion docs:**

- Runtime and file map: `[00-ARCHITECTURE.md](00-ARCHITECTURE.md)`
- Player-facing overview: `[01-OVERVIEW.md](01-OVERVIEW.md)`
- Economy and workforce depth: `[02-ECONOMIC-MODEL.md](02-ECONOMIC-MODEL.md)`, `[03-WORKFORCE-TECH.md](03-WORKFORCE-TECH.md)`

---

## 1. Stocks (what accumulates)

**Game-level aggregates** (`GameState` — see `[src/lib/game/types/game.ts](../src/lib/game/types/game.ts)`):

| Stock / record             | Role                                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `companies`                | Per-company state (financials, workforce, portfolio, tech, weekly budget inputs).                                                                                                        |
| `macro`                    | World economy, policy, milestones, asset prices, active black swans, cascades.                                                                                                           |
| `macroHistory[]`           | Append-only-ish history of dated macro snapshots (`MacroHistorySnapshot`) for charts and audits.                                                                                         |
| `eventLog`                 | Narrative and structured ledger entries (many systems append here).                                                                                                                      |
| `events`                   | Black swan catalog (often restored from defaults if missing on load).                                                                                                                    |
| `proposals`, `alliances`   | Negotiation layer; paused with policy votes in `[tickPipeline](../src/lib/server/game/loop/tickPipeline.ts)`.                                                                            |
| `tickCount`, `currentDate` | Simulation progression; `tickCount` is authoritative for some milestone indexing (see comments in `[gameLoopMacroAndEvents.ts](../src/lib/server/game/loop/gameLoopMacroAndEvents.ts)`). |

**Representative macro stocks** (`MacroState` — `[src/lib/game/types/macro/state.ts](../src/lib/game/types/macro/state.ts)`):

- **Money / prices:** `assetPrices`, `inflationRate`, `interestRate`, `btcCirculatingSupply`, `monetaryStandard`, Bitcoin transition fields (`btcTransitionPath`, `btcGradualRegime`, `plannedBitcoinStandardDate`, …).
- **Real economy proxies:** `globalGdp`, `unemploymentRate`, `debtToGdp`, `laborForce`, `globalPopulation`, `humanLaborScarcityMultiplier`, aggregate wealth trackers.
- **Tech / adoption:** `achievedMilestones`, `globalAIPopulation`, `aiProductivityGain`, `techProgressMultiplier`, `techProgressEventFactors`, `energyCostMultiplier`.
- **Shocks / policy:** `activeEvents`, `pendingCascades`, `structuralRegimeShifts`, `regulatoryEnvironment`, policy maps (`policyDecisions`, `policyOutcomeLedger`, `pendingPolicyQuestions`).
- **Market microstructure-ish:** correlation matrix, volatility cluster counters, bubble risk indices, histories where present.

**Representative company stocks** (`Company` — `[src/lib/game/types/company/interfaces.ts](../src/lib/game/types/company/interfaces.ts)`):

- **Liquidity / capital:** `cash`, `creditLine`, `creditUsed`, `totalDebt`, `activeLoans`, `portfolio`.
- **Operating snapshot:** `dailyRevenue`, `dailyCosts`, `weeklyRevenue`, `trailingAnnualRevenue`, `revenueGrowthRate`.
- **Valuation:** `valuation`, `sharesOutstanding`, `sharePrice`, `netWorth`, `valuationAtStartOfYear`.
- **Competitive positioning:** `marketShare`, `productQuality`, `brandStrength`.
- **Workforce:** `humanEmployees`, `aiEmployees`, `humanWorkforce`, `humanityMetrics`.
- **R&D path:** `techState` (`cumulativeRDSpend`, milestones, patents, RD focus).
- **Safety:** `safetyScore`, `cumulativeSafetyResearch` (fed from weekly R&D routing via `WeeklyBudget.rdSafetyShare`).
- **Player intent buffers:** `weeklyBudget`, `weeklyBudgetRemaining`, `investmentOrders` (cleared when processed weekly).

---

## 2. Flows (what moves quantities)

### 2.1 Per simulated day (almost everything)

One **game day** is advanced by `GameLoop.processDayTick()` — `[GameLoop.ts](../src/lib/server/game/loop/GameLoop.ts)`, which delegates non-paused work to `**executeGameSimulationDay()`** — `[gameLoopDayPhases.ts](../src/lib/server/game/loop/gameLoopDayPhases.ts)` (`SimulationDayPhase` ids, optional `**SimulationPhaseHooks**`for`afterMacro`/`afterEvents`/`afterWeekly`). The macro pipeline façade is `**advanceMacroPipeline()**`—`[gameLoopMacroFacade.ts](../src/lib/server/game/loop/gameLoopMacroFacade.ts)`, which wraps `**advanceMacroAndRecordSnapshot()\*\*`—`[gameLoopMacroAndEvents.ts](../src/lib/server/game/loop/gameLoopMacroAndEvents.ts)`.

Rough flow for that calendar day (`currentDate`), in order:

1. **Early exit:** if humans have unvoted pending policy and IDs are supplied, `processDayTick` returns without advancing (pause semantics).
2. **Sanity guards:** Bitcoin standard portfolio/financial repair (`[bitcoinStandardSanity.ts](../src/lib/server/game/loop/bitcoinStandardSanity.ts)`).
3. **Macro pipeline + snapshots + milestones + black swans:** `advanceMacroPipeline()` → `advanceMacroAndRecordSnapshot()` — `[gameLoopMacroAndEvents.ts](../src/lib/server/game/loop/gameLoopMacroAndEvents.ts)`:

- If `macroHistory` is empty, only `ensureMacroHistoryHasEntry` runs then return (cold start shortcut).
    - Otherwise: update market prices, macro economy, optional Bitcoin transition clock, `recordSnapshot`, process black swan rolls / cascades / cleanup, reconcile macro history rows after events, advance global tech and milestone unlocks from `tickCount`, policy queue hooks, AI population update (`updateGlobalAIPopulation`).

4. **Per-company daily financials:** `updateCompaniesDaily()` → drives `[updateCompany()](../src/lib/server/game/loop/CompanyUpdater.ts)` (revenue, costs, cash, discretionary budget consumption, valuation noise, bankruptcy checks, aggregated share-price warning batching via `[gameLoopDailyCompanies.ts](../src/lib/server/game/loop/gameLoopDailyCompanies.ts)`).
5. **Flavor periodic events:** `generatePeriodicEvents()` — `[EventGenerator.ts](../src/lib/server/game/loop/EventGenerator.ts)` (ambient world / macro bulletin style).
6. **If JavaScript weekday is Sunday (`getDay() === 0`):** weekly pass then population — see §2.2.
7. **If day-of-year is 1:** yearly pass — `[processYearlyUpdates()](../src/lib/server/game/loop/GameLoop.ts)`: `yearsElapsed`, structural decay, policy pruning baseline, valuations at start of year, `[applyIndustrySafetyRegulatoryDrift](../src/lib/server/game/lifecycle/industrySafetyRegulatoryDrift.ts)`.
8. `**currentDate` advances by one calendar day\*\*, `tickCount++`.

Real-time → multiple days happens **outside** this class via `[advanceSimulationTick](../src/lib/server/game/loop/tickPipeline.ts)` (time control, policy timeouts, fractional day accumulation).

```mermaid
flowchart TD
    dayTick[GameLoop.processDayTick]
    pause{Unvoted policy pause?}
    btcSanity[Bitcoin sanity checks]
    macro["advanceMacroPipeline plus afterMacro hook"]
    companiesDaily[updateCompaniesDaily]
    flavor[generatePeriodicEvents]
    sunday{Sunday?}
    weekly[processWeeklyUpdates + updateGlobalPopulation]
    jan1{Day_of_year equals 1?}
    yearly[processYearlyUpdates]
    bump[Advance currentDate tickCount]
    endPause[Return without advancing date]

    dayTick --> pause
    pause -->|yes| endPause
    pause -->|no| btcSanity --> macro --> companiesDaily --> flavor --> sunday
    sunday -->|yes| weekly --> jan1
    sunday -->|no| jan1
    jan1 -->|yes| yearly --> bump
    jan1 -->|no| bump
```

### 2.2 Per simulated week

On **each Sunday**, after that day’s macro + daily company updates:

- `**processWeeklyUpdates()`\*\* — orchestrator in `[WeeklyUpdateProcessor.ts](../src/lib/server/game/weekly/WeeklyUpdateProcessor.ts)`: AI budget pass, labor scarcity, per-company pipeline, global market-share redistribution, proposal cleanup/prune.
  Per active company `[processOneCompanyWeekly](../src/lib/server/game/weekly/WeeklyUpdateProcessor.ts)` delegates to `[weeklyAiWorkforce.ts](../src/lib/server/game/weekly/weeklyAiWorkforce.ts)` (bankruptcy mitigation + hires), `[weeklyRdAndPatents.ts](../src/lib/server/game/weekly/weeklyRdAndPatents.ts)` (RD/safety split, tech tree RD, patents), `[weeklyMarketingBrandQuality.ts](../src/lib/server/game/weekly/weeklyMarketingBrandQuality.ts)` (marketing, brand/decay/recovery caps, engineering/manufacturing caps), `[weeklySettlement.ts](../src/lib/server/game/weekly/weeklySettlement.ts)` (investments, recurring buys, loans, AI buybacks, dividends, incidents, credit, `weeklyRevenue` reset). Discretionary percentages use `[weeklySpendHelpers.ts](../src/lib/server/game/weekly/weeklySpendHelpers.ts)`.
- `**updateGlobalPopulation**` — macro population progression (`[macroPopulation.ts](../src/lib/game/macro/macroPopulation.ts)`).

**Note:** Weekly discretionary **refills** tie into daily logic: `[CompanyUpdater](../src/lib/server/game/loop/CompanyUpdater.ts)` sets `weeklyBudgetRemaining` each Sunday (`getDay() === 0`) before discretionary spend is modeled through the rest of the week.

---

## 3. Feedback loops (named system behaviors)

High-level reinforcing / balancing loops the code encodes explicitly or emerges from combined rules:

1. **Growth → discretionary → RD/marketing/engineering/manufacturing → quality & brand → market share** (`CorporateCalculator` usage in weekly + daily formulas).
2. **Global milestones → multiplier fields & policy prompts** (`advanceGlobalTech`, policy queue in macro pipeline).
3. **AI workforce / scarcity → wages & labor multiplier** (`computeAndSetHumanLaborScarcity`, workforce processors).
4. **Macro fear / sentiment → market shocks → portfolio & valuation feedback** (`MarketUpdater`, tail events, correlations).
5. **Safety-focused RD → lower incident hazard macro/company drift** versus capability RD → faster tech (`safetyScore`, regulatory drift yearly, AI incident rolls).
6. **Black swans / cascades → macro multiplier shocks → downstream tech/pricing** (`activeEvents`, `pendingCascades`, `techProgressEventFactors`).
7. **Bitcoin standard path → fiat confidence, adoption, asset pricing regimes** (`wouldTransitionToBitcoin`, transition clocks, BTC-specific sanity and bankruptcy thresholds).
8. **Policy resolutions → cascade weights / tech policy multipliers** (`policyOutcomeLedger`, `effectiveExclusiveCascadeWeight` and related helpers in `[eventCascades.ts](../src/lib/game/events/eventCascades.ts)`).

---

## 4. Delays (lags and staged effects)

| Mechanism                          | Where / idea                                                                                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Calendar delay for cascades**    | `pendingCascades` with scheduled `triggerDate` (`[queueCascadeEvent](../src/lib/game/events/eventCascades.ts)`).                                                            |
| **Gradual multi-year black swans** | Special processor path (`isMultiYearGradualEventId` in `[EventProcessor.ts](../src/lib/game/events/EventProcessor.ts)`).                                                    |
| **Structural regime drift**        | `structuralRegimeShifts.remainingYears`; yearly decay `[decayStructuralRegimeShifts](../src/lib/game/market/MarketUpdater.ts)`.                                             |
| **Policy vote deadlines**          | Real-time vote windows and pause of simulation days `[tickPipeline](../src/lib/server/game/loop/tickPipeline.ts)` + `[policyQueue](../src/lib/game/policy/policyQueue.ts)`. |
| **Weekly vs daily separation**     | Budget discretionary refills Sundays; amortizing loans and weekly capex-ish actions in weekly processor.                                                                    |
| **Valuation smoothing**            | Daily cap + exponential smoothing toward raw valuation `[CompanyUpdater](../src/lib/server/game/loop/CompanyUpdater.ts)`.                                                   |
| **Milestone unlocking**            | Progress accumulates over many days before unlocking (`[advanceGlobalTech](../src/lib/game/techTree/techTree.ts)` / `tickCount` indexing).                                  |

---

## 5. Randomness inventory (Into the Singularity only)

Keeping two tracks helps future deterministic simulation work:

- **`Math.random()`** — not replay-deterministic unless stubbed globally.
- **`RandomNumberGenerator`** from **`multiplayer-framework/shared`** — deterministic given seed string / state snapshot.

### 5.1 Uses `RandomNumberGenerator` (seeded draws)

| Module                                                                                            | Typical use                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[server/game/loop/CompanyUpdater.ts](../src/lib/server/game/loop/CompanyUpdater.ts)`             | Per-company valuation idiosyncratic noise seeded by date + `company.id`.                                                                                                                |
| `[game/company/formulas/valuation.ts](../src/lib/game/company/formulas/valuation.ts)`             | Valuation formula draws.                                                                                                                                                                |
| `[server/game/weekly/weeklyRdAndPatents.ts](../src/lib/server/game/weekly/weeklyRdAndPatents.ts)` | Patent discovery probability draw per company-week.                                                                                                                                     |
| `[server/game/weekly/aiSafetyIncidents.ts](../src/lib/server/game/weekly/aiSafetyIncidents.ts)`   | AI weekly safety incident stochasticity.                                                                                                                                                |
| `[game/events/EventProcessor.ts](../src/lib/game/events/EventProcessor.ts)`                       | Daily black-swan eligibility Bernoulli rolls; passes RNG into `activateEvent` duration, secondary branches, and cascade queueing.                                                       |
| `[game/events/eventCascades.ts](../src/lib/game/events/eventCascades.ts)`                         | Exclusive weighted cascade pick; independent cascade Bernoulli rolls.                                                                                                                   |
| `[game/events/processor/cascades.ts](../src/lib/game/events/processor/cascades.ts)`               | Due-date cascade firing uses same RNG stream for activation + follow-ups.                                                                                                               |
| `[game/events/processor/worldEvents.ts](../src/lib/game/events/processor/worldEvents.ts)`         | `singularity_near` activation duration + cascade rolls.                                                                                                                                 |
| `[game/events/processor/bitcoinStandard.ts](../src/lib/game/events/processor/bitcoinStandard.ts)` | Transition-clock path (crisis + gradual): segment sampling, optional quantum cascade, activation/secondary effects; cascade `bitcoin_standard` passes RNG for drift seeding + duration. |
| `[server/game/loop/EventGenerator.ts](../src/lib/server/game/loop/EventGenerator.ts)`             | Ambient bulletin daily hazards (`generatePeriodicEvents`).                                                                                                                              |
| `[game/policy/policyResolution.ts](../src/lib/game/policy/policyResolution.ts)`                   | Vote and scenario resolution rolls when `simulationRng` is supplied.                                                                                                                    |
| `[game/policy/policyQueue.ts](../src/lib/game/policy/policyQueue.ts)`                             | Scenario auto-resolve passes RNG into resolution + narrative hooks.                                                                                                                     |
| `[game/policy/policyNarrativeRolls.ts](../src/lib/game/policy/policyNarrativeRolls.ts)`           | Narrative cascade follow-ups when `simulationRng` is supplied (fallback otherwise).                                                                                                     |

### 5.2 Uses `Math.random()` (or wrappers that ultimately use it)

Broad macro/market/company noise paths still call `Math.random()` (or Box–Muller built on it). The **black-swan / ambient / policy-resolution hot path** in §5.1 consumes the persisted `simulationRng` stream where wired; remaining `Math.random()` here is everything else until a later migration.

| Module                                                                                            | Typical use                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `[game/events/processor/core.ts](../src/lib/game/events/processor/core.ts)`                       | `activateEvent` duration sampling when callers omit an injected `random01()` (legacy / tests).                                    |
| `[game/events/processor/bitcoinStandard.ts](../src/lib/game/events/processor/bitcoinStandard.ts)` | `triggerBitcoinStandardEvent` post-transition drift seeding and catalog activation when `options.rng` is omitted (e.g. tests).    |
| `[game/policy/policyNarrativeRolls.ts](../src/lib/game/policy/policyNarrativeRolls.ts)`           | `Math.random()` only when `simulationRng` is omitted (back-compat).                                                               |
| `[game/state/initialMacroState.ts](../src/lib/game/state/initialMacroState.ts)`                   | Initialization variation (example: `debtToGdp` baseline).                                                                         |
| `[game/macro/indicators/*.ts](../src/lib/game/macro/indicators)`                                  | Indicator noise paths (fiat confidence, sentiment, inflation jitter, quarterly debt-to-GDP fluctuation — see grep for full list). |
| `[game/market/correlations.ts](../src/lib/game/market/correlations.ts)`                           | `normalRandom()` Box-Muller uses two `Math.random()` draws per call; shocks to correlation drift.                                 |
| `[game/market/updater/tailAndCluster.ts](../src/lib/game/market/updater/tailAndCluster.ts)`       | Fat-tail daily shock sampling.                                                                                                    |
| `[game/market/stockBubble.ts](../src/lib/game/market/stockBubble.ts)`                             | Burst timing / magnitude stochasticity.                                                                                           |
| `[game/company/formulas/revenue.ts](../src/lib/game/company/formulas/revenue.ts)`                 | Daily revenue multiplicative noise band.                                                                                          |
| `[game/techTree/techProgress.ts](../src/lib/game/techTree/techProgress.ts)`                       | Progress jitter scaling.                                                                                                          |
| `[game/company/companyInit.ts](../src/lib/game/company/companyInit.ts)`                           | Starting capital / headcount randomization in range.                                                                              |
| `[game/ai/aiSetup.ts](../src/lib/game/ai/aiSetup.ts)`                                             | AI lobby / setup random picks.                                                                                                    |

**Tests:** Monte Carlo parity checks live in [`techTreeBalance.test.ts`](../src/lib/game/techTree/__tests__/techTreeBalance.test.ts), which imports the shared harness [`singularityTimelineBatchSimulation.ts`](../src/lib/game/simulation/singularityTimelineBatchSimulation.ts). Treat seeded `Math.random()` in that harness as test noise, not production simulation.

### 5.3 Batch reports (singularity timeline harness)

Run [`scripts/singularity-batch-report.ts`](../scripts/singularity-batch-report.ts)
via<br> `npm run simulate:singularity-report -w into-the-singularity -- --help`<br>

It writes timestamped **HTML + JSON** under `packages/into-the-singularity/reports/` (gitignored). `--paths`
lists **policy scenarios** exactly as in **Game Settings → Policy Scenario** (`none` matches an empty selection; other tokens are `PolicyScenarioId` values such as `fast-tech`, `slow-tech`, `pro-crypto`, `slow-tech-pro-crypto`, …).
Total runs = seeds × scenarios. The harness uses milestone-gated resolution via `getPolicyScenarioResolution`
(same as the game’s scenario preset path). The harness also runs a **daily Bitcoin adoption slice** (`updateBitcoinAdoption`, `updateFiatConfidence`, `checkMonetaryStandardTransition`) so `wouldTransitionToBitcoin` can turn true as in the main loop (full `monetaryStandard === 'bitcoin'` still requires company conversion and `bitcoin_standard` events).
Reports include **days to singularity**, **BTC transition gate** (`wouldTransitionToBitcoin`),
paired slow−fast tech gap when both `slow-tech` and `fast-tech` are present, and per-scenario aggregates.
Balance target for the default `none` path is a median singularity calendar year near **2037** (see `npm run test:balance -w into-the-singularity`).

This example will do 128 runs for each of the main sceanrios:<br>
`npm run simulate:singularity-report -w into-the-singularity -- --seeds 1-128 --paths none,pro-crypto,anti-crypto,fast-tech,slow-tech,fast-tech-anti-crypto,fast-tech-pro-crypto,slow-tech-pro-crypto,slow-tech-anti-crypto`

---

## 6. Invariant and responsibility checklist (design-time)

Use this when adding new rules so system behavior stays coherent.

### 6.1 Ordering and side effects

- **`processDayTick` order** is a public contract for save compatibility and debugging. New daily effects should declare whether they belong in macro, company-daily, weekly, or yearly phases (see §2).
- **`macroHistory` / `recordSnapshot`:** macro pipeline owns recording; event follow-ups call `updateLastSnapshotAfterEvents` where needed ([`gameLoopMacroAndEvents.ts`](../src/lib/server/game/loop/gameLoopMacroAndEvents.ts)). Avoid writing duplicate snapshot rows from unrelated modules without coordinating with that flow.
- **`tickCount` vs calendar:** prefer `tickCount` when modeling progress that must survive odd `startDate` / merge edge cases (see comments near `advanceGlobalTech` invocation).

### 6.2 Economic and accounting sanity

- **Cash and debt:** mutations should keep `totalDebt`, `creditUsed`, and loans arrays consistent (`processWeeklyLoans`, `declareValuationBankruptcy`, etc.).
- **Shares outstanding:** reductions (buybacks) must respect minimum outstanding constants ([`weeklySettlement.ts`](../src/lib/server/game/weekly/weeklySettlement.ts) clamps with `MIN_SHARES_OUTSTANDING`).
- **`weeklyBudgetRemaining`:** discretionary spend should trace back to smoothed discretionary calculation — avoid divergent parallel formulas unless documented.
- **Bitcoin standard edge cases:** use shared helpers for caps, treasury exclusions, bankruptcy thresholds (`CompanyUpdater`, bitcoin sanity passes).

### 6.3 Randomness hygiene

- The **daily black-swan / ambient / (wired) policy** stack uses the persisted `simulationRng` from [`simulationRng.ts`](../src/lib/game/simulation/simulationRng.ts) for Bernoulli rolls, `activateEvent` duration sampling on those paths, secondary effect branches, and cascade queueing (see §5.1).
- New **binary / multicategory stochastic choices on the simulation hot path** should prefer injecting that RNG (or a scoped `() => rng.next()`) rather than scattering `Math.random()` without central seeding semantics.
- Seeded RNGs must use **collision-resistant seed strings** if multiple draws happen same day (`CompanyUpdater` template: ISO date slice + stable entity id).

### 6.4 Multiplayer correctness

- **Policy pause** and proposal pause interact with ticking ([`tickPipeline`](../src/lib/server/game/loop/tickPipeline.ts), `advanceSimulationTick`). Time-affecting features must tolerate `daysToProcess === 0`.

---

## 7. Future documentation hooks (later phases)

When implementing explicit simulation phases or a replay harness, extend this doc with:

- Phase boundary invariant assertions (automated checks per phase).
- A single sequence diagram aligning `tickPipeline` policy resolution with intra-day ordering.
- Cross-links from each named feedback loop to the exact formulas and constants.
