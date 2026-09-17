# Into the Singularity - Politics, Events & Interactions

## 10. Political System

The game uses a **policy-question** system tied to tech milestones rather than a full election cycle. Political stability and regulatory environment are macro state; policy choices affect macro and humanity metrics.

**Pause while voting:** simulation time freezes while any active human has an unvoted pending policy question. The wall-clock `voteDeadlineAt` resolves the question (recording **abstain** for non-voters) so a missed vote cannot pause the world indefinitely. Pending deals that involve humans also pause time; each deal has a wall-clock `respondDeadlineAt` (default 60s) that auto-expires the proposal even when game-days are frozen.

**Macro political/regulatory state:** **`src/lib/game/types/macro/state.ts`** (`politicalStability`, `regulatoryEnvironment`).  
**Policy questions (catalog, effects, resolution):** **`src/lib/game/policy/policyQuestions.ts`**, **`src/lib/game/policy/policyEffects.ts`**, **`src/lib/game/policy/policyQueue.ts`**.  
**Lobbying and regulatory effects:** **`src/lib/game/company/formulas.ts`** and budget application (lobbying spend) in **`src/lib/server/game/WeeklyUpdateProcessor.ts`** or **`src/lib/game/constants/industryBudgetPreferences.ts`**.

---

## 11. Black Swan Events

### 11.1 Event Structure

Event types (`BlackSwanEvent`, `EventDuration`, `EventEffect`, `ConditionalEffect`, `CascadeTrigger`, etc.) are in **`src/lib/game/types/events.ts`**. Effect types and application: **`src/lib/game/events/eventEffectHandlers.ts`**.

### 11.2 Black Swan Events Catalog

Events are defined per category. The combined list is built in **`src/lib/game/events/definitions/index.ts`** and re-exported via **`src/lib/game/events/eventCatalog.ts`** (prefer `eventCatalog.ts` for imports). Per-category sources:

- **`src/lib/game/events/definitions/financial/`** (`base/` slices plus **`cascadeEvents.ts`**)
- **`src/lib/game/events/definitions/geopoliticalEvents.ts`**
- **`src/lib/game/events/definitions/socialEvents.ts`**
- **`src/lib/game/events/definitions/bitcoinEvents.ts`**
- **`src/lib/game/events/definitions/nuclearEvents.ts`**
- **`src/lib/game/events/definitions/technologyDisasterEvents.ts`**
- **`src/lib/game/events/definitions/catastrophicEvents.ts`**
- **`src/lib/game/events/definitions/extraordinaryEvents.ts`**
- **`src/lib/game/events/definitions/emergingRisksEvents.ts`**

### 11.3 Event Processing

Daily event roll, application of effects, and cascade queuing: **`src/lib/game/events/EventProcessor.ts`** (`processBlackSwanEvents`). Integration in the tick: **`src/lib/server/game/GameLoop.ts`**.

### 11.4 Prerequisites, policy links, and context multipliers

- **Milestone and macro string prerequisites** (`prerequisiteMet` in **`src/lib/game/events/eventCatalog.ts`**): `unemployment_16`, `inflation_15`, `inflation_20`, `debt_to_gdp_1`, plus any achieved tech milestone id.
- **Policy blocking and per-event probability** (`blockedByPolicy`, `probabilityModifiersFromPolicy` on **`BlackSwanEvent`**): evaluated in **`eventCatalog.ts`** (`getAvailableEvents`, `getPolicyProbabilityMultiplier`).
- **Inflation-linked scaling** (e.g. austerity, hyperinflation): **`src/lib/game/events/inflationProbabilityModifiers.ts`**.
- **Cross-cutting context scaling** (stability, energy policies, robot governance, CBDC/Bitcoin adoption, space policy, fusion milestones, etc.): **`src/lib/game/events/eventContextProbabilityModifiers.ts`**, multiplied in **`src/lib/game/events/blackSwanRiskDeck.ts`** (`computeAdjustedDailyBlackSwanProbability`) together with the factors above. The World risk deck exposes the context factor per row as `contextMultiplier`.

---

## 12. Player Interactions

### 12.1 Negotiation System

Proposal types, terms, and status are in **`src/lib/game/types/proposals.ts`** (`Proposal`, `ProposalType`, `ProposalTerms`, `TradeItem`). Creation and response flow: **`src/lib/game/proposals/proposals.ts`**, **`src/lib/game/proposals/DealValidator.ts`**, **`src/lib/game/proposals/proposalExecution.ts`**. API: **`src/routes/api/game/[gameId]/proposal/+server.ts`**.

### 12.2 Proposal Flow

Create, respond, counter, and expire logic: **`src/lib/game/proposals/proposals.ts`** and proposal execution in **`src/lib/game/proposals/proposalExecution.ts`**.

### 12.3 M&A Mechanics

Acquisition and deal execution: **`src/lib/game/proposals/proposalExecution.ts`** and **`src/lib/game/proposals/DealValidator.ts`**. Constants: **`src/lib/game/constants/dealConstants.ts`**.

### 12.4 Player Information Visibility

What is public vs hidden (company name, valuation, revenue, employees, cash, debt, budget, portfolio, etc.) is defined in **`src/lib/game/company/playerVisibility.ts`** and **`src/lib/game/types/company.ts`** (`PublicCompanyInfo`).
