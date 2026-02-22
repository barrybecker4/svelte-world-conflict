# Into the Singularity - Economic Model

## 5. Economic Model

### 5.1 Company Financial State

Company financials, daily costs, and weekly budget structure are defined in **`src/lib/game/types/company.ts`** (`Company`, `DailyCosts`, `WeeklyBudget`, etc.). Revenue and cost calculations use **`src/lib/game/company/formulas.ts`** and **`src/lib/game/company/CorporateCalculator.ts`**.

### 5.2 Weekly Budget Allocation

`WeeklyBudget` (R&D/marketing/lobbying percentages, hiring plan, investment orders, loan request/repayment) is in **`src/lib/game/types/company.ts`**. Allocation UI and application: **`src/lib/components/pages/AllocatePage.svelte`**, **`src/lib/server/game/WeeklyUpdateProcessor.ts`**.

### 5.3 Revenue Calculation

Daily revenue formula (TAM, quality/brand multipliers, location, monetary standard, variance) is implemented in **`src/lib/game/company/formulas.ts`**. TAM and industry logic: **`src/lib/game/company/CorporateCalculator.ts`** (`calculateCurrentTAM` and related). TAM is nominal under fiat/transitional (scaled by cumulative inflation); under Bitcoin standard it is not inflation-adjusted. Financial services TAM is reduced at high bitcoin adoption (down to about 10% at full adoption) to reflect less borrowing, lending, and financialization in a deflationary environment.

### 5.3.1 Market Share (Dynamic)

Market share is updated weekly; only active companies in the same industry compete. Competitiveness, floor/cap, and rest-of-market behavior are in **`src/lib/game/company/CorporateCalculator.ts`** (`redistributeMarketShareByIndustry`). Called from **`src/lib/server/game/WeeklyUpdateProcessor.ts`**.

### 5.4 Cost Calculation

Daily costs (payroll, AI services, infrastructure, debt service, discretionary from weekly budget) are in **`src/lib/game/company/formulas.ts`** and **`src/lib/server/game/WorkforceProcessor.ts`**. Inflation/deflation and monetary-standard handling: **`src/lib/game/company/formulas.ts`**, **`src/lib/game/constants`** (locations, AI tier costs).

### 5.5 Global GDP

GDP level and growth rate updates, tech/milestone boosts, growth cap and floor, and unemployment cap are in **`src/lib/game/macro/macroEconomy.ts`** and **`src/lib/game/macro/macroIndicators.ts`**.

### 5.6 Company Valuation

Valuation formula (revenue, P/S ratio, growth/profitability/tech premiums, monetary standard) is in **`src/lib/game/company/formulas.ts`** and **`src/lib/game/company/CorporateCalculator.ts`** (`getIndustryPSRatio`).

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

### 6.5 Economic Behavior Under Bitcoin Standard

Under Bitcoin standard, deflation is tied to global GDP growth: **deflation = g/(1+g)** where g = GDP growth rate (fixed money supply implies prices fall to 1/(1+g); e.g. 100% growth → 50% deflation, things cost half as much). 
During **transitional** (mixed system, still displayed in fiat), inflation is not capped: the same fiat-style drivers apply but with a stronger loss-of-confidence term so inflation can run away as the fiat system breaks down; 
cumulative inflation is accumulated so displayed fiat values reflect that. 
Behavioral differences (inflation vs deflation, wages, borrowing, valuations) are implemented where formulas branch on `macro.monetaryStandard`: **`src/lib/game/company/formulas.ts`**, **`src/lib/game/market/loans.ts`**, **`src/lib/game/macro/macroIndicators.ts`**, **`src/lib/game/company/CorporateCalculator.ts`**.

### 6.6 Lending & Borrowing Mechanics

Loan cost and credit availability under fiat vs Bitcoin standard: **`src/lib/game/market/loans.ts`**.

### 6.7 Wage Dynamics Under Bitcoin Standard

Payroll and wage logic under deflation (if modeled) are in **`src/lib/game/company/formulas.ts`** and **`src/lib/server/game/WorkforceProcessor.ts`**.

### 6.8 Currency Display Toggle

Display mode (fiat vs Bitcoin) and formatting: **`src/lib/game/utils/currencyDisplay.ts`**, **`src/lib/composables/useCurrencyFormatter.ts`**, **`src/lib/stores/currencyDisplay.ts`**.

---

## 7. Markets & Trading

### 7.1 Tradeable Assets

Asset types and config (volatility, drivers, etc.) are in **`src/lib/game/types/events.ts`** (`TradableAsset`) and market/price logic in **`src/lib/game/market/MarketUpdater.ts`** and **`src/lib/game/market/investments.ts`**. Initial prices come from game config (**`src/lib/game/types/game.ts`**).

### 7.2 Player Company Shares

Company shares (e.g. shares outstanding, share price) are on **`Company`** in **`src/lib/game/types/company.ts`**. Trading and portfolio logic: **`src/lib/game/market/investments.ts`**, **`src/lib/game/market/MarketUpdater.ts`**.

### 7.3 Order Types

Market vs limit orders and execution are defined and used in **`src/lib/game/market/investments.ts`** and related API/handlers.
