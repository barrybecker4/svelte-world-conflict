# Into the Singularity - Economic Model

## 5. Economic Model

### 5.1 Company Financial State

Company financials, daily costs, and weekly budget structure are defined in **`src/lib/game/types/company.ts`** (`Company`, `DailyCosts`, `WeeklyBudget`, etc.). Revenue and cost calculations use **`src/lib/game/company/formulas.ts`** and **`src/lib/game/company/CorporateCalculator.ts`**.

### 5.2 Weekly Budget Allocation

`WeeklyBudget` (R&D/marketing/lobbying percentages, hiring plan, investment orders, loan request/repayment) is in **`src/lib/game/types/company.ts`**. Allocation UI and application: **`src/lib/components/pages/AllocatePage.svelte`**, **`src/lib/server/game/WeeklyUpdateProcessor.ts`**.

### 5.3 Revenue Calculation

Daily revenue formula (TAM, quality/brand multipliers, location, monetary standard, variance) is implemented in **`src/lib/game/company/formulas.ts`**. TAM and industry logic: **`src/lib/game/company/CorporateCalculator.ts`** (`calculateCurrentTAM` and related). TAM is nominal under fiat/transitional (scaled by cumulative inflation); under Bitcoin standard it is not inflation-adjusted. Financial services TAM is reduced at high bitcoin adoption (down to about 10% at full adoption) to reflect less borrowing, lending, and financialization in a deflationary environment. Under Bitcoin standard, industry-specific TAM modifiers (tech, events, policy) are normalized proportionally so the **sum** of industry TAMs never exceeds `min(circulating BTC supply, globalGdpBtc)`.

### 5.3.1 Market Share (Dynamic)

Market share is updated weekly; only active companies in the same industry compete. Competitiveness, floor/cap, and rest-of-market behavior are in **`src/lib/game/company/CorporateCalculator.ts`** (`redistributeMarketShareByIndustry`). Called from **`src/lib/server/game/WeeklyUpdateProcessor.ts`**.

### 5.4 Cost Calculation

Daily costs (payroll, AI services, infrastructure, debt service, discretionary from weekly budget) are in **`src/lib/game/company/formulas.ts`** and **`src/lib/server/game/WorkforceProcessor.ts`**. Inflation/deflation and monetary-standard handling: **`src/lib/game/company/formulas.ts`**, **`src/lib/game/constants`** (locations, AI tier costs).

### 5.5 Global GDP

GDP level and growth rate updates, tech/milestone boosts, growth cap and floor, and unemployment cap are in **`src/lib/game/macro/macroEconomy.ts`** and **`src/lib/game/macro/indicators/gdp.ts`**.

**Under Bitcoin standard:** The game distinguishes _real output growth_ (the rate at which quantity of goods and services grows) from _nominal GDP in BTC_. With a fixed money supply, nominal GDP in BTC can **fall** over time even as real living standards rise (as in the 19th century gold standard). At transition, `globalGdpBtc` is set from `globalGdp / bitcoinPrice`; each quarter it is updated with real growth, deflation, and a small velocity-of-money term so it may trend down. The UI labels the growth rate "Real output growth" under Bitcoin standard. Velocity of money is modeled with a small upward drift and ceiling (**`gdp.ts`**).

### 5.5.1 Energy Throughput and Median Home Price

**Energy throughput** (TW/day, baseline 18) is a post-scarcity-friendly growth metric: it grows with fusion/space milestones and real output (**`src/lib/game/macro/indicators/energyAndHousing.ts`**). **Median home price** (in BTC under Bitcoin standard, or derived from real estate otherwise) reflects land scarcity; under Bitcoin standard it can fall with deflation but is floored by land value.

### 5.6 Company Valuation

Valuation formula (revenue, P/S ratio, growth/profitability/tech premiums, monetary standard) is in
**`src/lib/game/company/formulas.ts`** and **`src/lib/game/company/CorporateCalculator.ts`** (`getIndustryPSRatio`).
Under **Bitcoin standard**, company valuation is capped at 1× annual earnings (P/E ≤ 1) for profitable companies,
reflecting deflationary hard-money valuation; unprofitable companies are not subject to this cap.

---

## 6. Monetary Systems: Fiat vs Bitcoin Standard

### 6.1 Core Concept

The game models a potential transition from fiat to a Bitcoin standard, changing economic behavior and strategy.

### 6.2 Monetary System State

Macro monetary fields (`monetaryStandard`, `fiatConfidence`, `bitcoinAdoption`, `btcDeflationRate`, etc.) are in **`src/lib/game/types/macro.ts`**. Determination of current standard and transitions: **`src/lib/game/macro/macroIndicators.ts`**.

### 6.3 Bitcoin Wealth-Share Model

Bitcoin price target, supply decay, and adoption-driven behavior are implemented in the macro/market logic; see **`src/lib/game/macro/macroEconomy.ts`** and **`src/lib/game/market/MarketUpdater.ts`** for BTC price and adoption updates.

### 6.4 Events That Shift the Balance

Events that change fiat confidence or Bitcoin adoption are defined by their effects in the event definitions. See **`src/lib/game/events/definitions/`** (e.g. **`bitcoinEvents.ts`**, **`financialEvents.ts`**) and **`src/lib/game/events/eventEffectHandlers.ts`** for effect application.

When **`wouldTransitionToBitcoin`** fires (**`src/lib/game/macro/indicators/monetaryTransition.ts`**), the simulation starts a **transition clock** (**`triggerBitcoinTransitionClock`** in **`src/lib/game/events/processor/bitcoinStandard.ts`**) instead of a single fixed horizon:

- **Crisis path** — **`bitcoin_standard_approaching`**: at least **twelve months** to **`bitcoin_standard`** (see **`BTC_CRISIS_MONTHS_BEFORE_STANDARD`**), coercive conversion narrative, penalty multiplier on the final cascade (**`src/lib/game/events/processor/cascades.ts`**), and harsher macro shocks than the orderly path. Classifier: **`getBitcoinTransitionPath`** in **`src/lib/game/macro/bitcoinTransitionPath.ts`** (emergency path only when that function’s stress thresholds indicate a genuinely severe regime; otherwise the gradual path is used).
- **Gradual path (non-emergency)** — **`resolveBtcGradualRegimeFromPolicyLedger`** (**`src/lib/game/macro/btcGradualRegimeFromPolicyLedger.ts`**) picks **`macro.btcGradualRegime`**: either **`scheduled_full`** or **`hybrid_permanent`** (policy ledger score plus a small RNG band).
    - **`scheduled_full`**: staged **`btc_transition_*`** world events in **`bitcoinEvents.ts`**: strategic commitment, dual legal tender, dollar sunset, final approach, then **`bitcoin_standard`** over a sampled **5–10 calendar years** total, **fair (1×) conversion** at handoff. Pending cascades are queued programmatically; **`macro.plannedBitcoinStandardDate`** supports `{TRANSITION_DATE}` copy and AI conversion timing when the final cascade is far out (**`src/lib/game/utils/bitcoinStandardSchedule.ts`**).
    - **`hybrid_permanent`**: **`btc_transition_hybrid_dual_anchor`** starts the clock with **no** dated **`bitcoin_standard`** cascade; dual tender remains indefinite. **`queueRecoveryBitcoinStandardCascade`** (**`src/lib/game/events/processor/cascades.ts`**) must **not** enqueue **`bitcoin_standard`** while **`btcGradualRegime === 'hybrid_permanent'`**. Transitional CPI stress is damped while the anchor is active (**`src/lib/game/macro/indicators/inflation.ts`**, **`src/lib/game/macro/runtime/cumulativeInflation.ts`**).

### 6.5 Economic Behavior Under Bitcoin Standard

Under Bitcoin standard, deflation is tied to real output growth: **deflation = g/(1+g)** where g = real GDP growth rate (fixed money supply implies prices fall; e.g. 100% growth → 50% deflation). Nominal GDP measured in BTC may fall over time while real prosperity rises.  
During **transitional** (mixed system, still displayed in fiat), inflation is not capped: the same fiat-style drivers apply but with a stronger loss-of-confidence term so inflation can run away as the fiat system breaks down; cumulative inflation is accumulated so displayed fiat values reflect that.  
Behavioral differences (inflation vs deflation, wages, borrowing, valuations) are implemented where formulas branch on `macro.monetaryStandard`: **`src/lib/game/company/formulas.ts`**, **`src/lib/game/market/loans.ts`**, **`src/lib/game/macro/macroIndicators.ts`**, **`src/lib/game/company/CorporateCalculator.ts`**. Under Bitcoin standard, **company valuation is capped at 1× annual earnings** (P/E ≤ 1) for profitable companies, reflecting the deflationary money supply: equity value does not exceed one year of earnings.  
Industry TAM under a Bitcoin numeraire uses **`src/lib/game/company/market/tam.ts`**; **finance** receives an additional haircut once `monetaryStandard === 'bitcoin'` (intermediation shrinks under hard money).

### 6.6 Debt Under Bitcoin Standard

Under a hard money standard, governments cannot monetize debt. At **transition**, a one-time partial paydown of sovereign debt is applied using a synthetic government BTC reserve (fraction of allocable supply; see **`GOVERNMENT_BTC_RESERVE_FRACTION`** in **`bitcoinConstants.ts`**). **`src/lib/game/events/EventProcessor.ts`** (`applyDebtPaydownAtBitcoinStandard`) computes the paydown; the achievement dialog in **`bitcoinEvents.ts`** explains reserve paydown, phased surpluses, and why government debt is not feasible under hard money. After transition, **`src/lib/game/macro/indicators/debtToGdp.ts`** applies a quarterly paydown toward zero (no new debt; remaining debt paid via primary surpluses).

### 6.7 Lending & Borrowing Mechanics

Loan cost and credit availability under fiat vs Bitcoin standard: **`src/lib/game/market/loans.ts`**.

### 6.8 Wage Dynamics Under Bitcoin Standard

Payroll and wage logic under deflation (if modeled) are in **`src/lib/game/company/formulas.ts`** and **`src/lib/server/game/WorkforceProcessor.ts`**.

### 6.9 Currency Display Toggle

Display mode (fiat vs Bitcoin) and formatting: **`src/lib/game/utils/currencyDisplay.ts`**, **`src/lib/composables/useCurrencyFormatter.ts`**, **`src/lib/stores/currencyDisplay.ts`**.

### 6.10 Macro Tooltips (Post-Scarcity Framing)

In-game tooltips for macro indicators (GDP, real output growth, inflation, unemployment, debt/GDP, energy throughput, median home) explain why metrics can behave differently under a Bitcoin standard and post-scarcity (e.g. nominal GDP in BTC falling while living standards rise; high unemployment as leisure). Copy is centralized in **`src/lib/game/utils/macroTooltipCopy.ts`** and keyed by metric and `monetaryStandard`; **WorldPage** and **DashboardPage** use it for **MetricTooltip** text.

---

## 7. Markets & Trading

### 7.1 Tradeable Assets

Asset types and config (volatility, drivers, etc.) are in **`src/lib/game/types/events.ts`** (`TradableAsset`) and market/price logic in **`src/lib/game/market/MarketUpdater.ts`** and **`src/lib/game/market/investments.ts`**. Initial prices come from game config (**`src/lib/game/types/game.ts`**).

### 7.2 Player Company Shares

Company shares (e.g. shares outstanding, share price) are on **`Company`** in **`src/lib/game/types/company.ts`**. Trading and portfolio logic: **`src/lib/game/market/investments.ts`**, **`src/lib/game/market/MarketUpdater.ts`**.

### 7.3 Order Types

Market vs limit orders and execution are defined and used in **`src/lib/game/market/investments.ts`** and related API/handlers.
