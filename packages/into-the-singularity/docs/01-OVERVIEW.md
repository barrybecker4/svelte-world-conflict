# Into the Singularity - Game Design Document

**Version:** 1.0  
**Genre:** Grand Strategy Economic Simulation  
**Platform:** Desktop & iPad (Svelte + Cloudflare)  
**Players:** 2-100 (humans + AI bots)

---

## 1. Game Overview

### 1.1 Concept

"Into the Singularity" is a multiplayer grand strategy simulation where players act as CEOs navigating their companies through the most transformative decades in human history. Starting from the current date, players allocate resources weekly while the world advances through AI breakthroughs, robotics proliferation, energy revolutions, and potential economic paradigm shifts—including a possible transition from fiat currency to a Bitcoin standard.

### 1.2 Core Loop

```
Weekly: Set budget allocations
        ↓
Daily:  Simulation tick runs
        - Revenue calculated
        - Costs deducted
        - Markets update
        - Tech progresses
        - Events may trigger
        ↓
Observe: Dashboard updates
         Macro indicators shift
         Other players' moves visible
         ↓
Adapt:   Adjust strategy for next week
```

### 1.3 Key Themes

1. **Resource allocation under uncertainty** - Balance short-term survival vs. long-term bets on exponential tech
2. **Monetary paradigm exploration** - Experience how a Bitcoin standard fundamentally changes economic behavior
3. **AI transition dynamics** - Manage the shift from human to AI workforce
4. **Strategic adaptation** - React to black swan events and competitor moves

### 1.4 Educational Goals

- Help players understand deflationary economics under a Bitcoin standard
- Explore how exponential technology changes economic fundamentals
- Demonstrate the interplay between technological progress and social/political systems

---

## 2. Game Configuration

**Game creation settings (host configurable):** `GameConfiguration`, `EndCondition`, and related types are defined in **`src/lib/game/types/game.ts`**. Defaults and validation live in the configuration UI and API: **`src/lib/components/configuration/GameConfiguration.svelte`**, **`src/routes/api/game/new/+server.ts`**, **`src/lib/server/api-utils.ts`**.

**Per-player setup (at join):** `PlayerSetup` (company name, industry, location, starting tier) is in **`src/lib/game/types/game.ts`**. Join flow and validation: **`src/lib/components/lobby/JoinGameDialog.svelte`**, **`src/lib/server/api-utils.ts`**.

---

## 3. Time System

Time is driven by a configurable rate (game-days per real second). Human players vote via a slider; the actual rate is the mean of human votes. AI players do not affect time. When all humans set the slider to 0, time stops.

**Implementation:** **`src/lib/game/time/TimeControl.ts`** (rate calculation, player votes), **`src/lib/game/types/game.ts`** (`TimeControl` interface). Budget allocations take effect at the start of each game-week; see weekly processing in **`src/lib/server/game/WeeklyUpdateProcessor.ts`** and **`src/lib/server/game/loop/GameLoop.ts`**.

**Systems model (stocks, flows, tick order, randomness, invariants):** see **[06-SYSTEM-MODEL.md](06-SYSTEM-MODEL.md)**.

---

## 4. Company Setup

### 4.1 Industries

Industry enum, display names, base TAM, margins, tech-tree starts, volatility, and regulatory exposure are the single source of truth in **`src/lib/game/constants`** (`Industry` type re-exported from **`src/lib/game/types/core.ts`**, `INDUSTRIES` and `IndustryConfig` in `constants.ts`).

### 4.2 Locations

Location enum and config (cost/talent/revenue multipliers, tax rate, regulatory friction, industry bonuses) are in **`src/lib/game/constants`** (`Location` in **`src/lib/game/types/core.ts`**, `LOCATIONS` and `LocationConfig` in `constants.ts`).

### 4.3 Starting Tiers

Capital range, employee range, and credit limit per tier are in **`src/lib/game/constants`** (`STARTING_TIERS`, `StartingTierConfig`). Used at company creation in **`src/lib/game/company/companyInit.ts`**.

### 4.4 Industry Pivot

Design note: players may change industries mid-game (cost, transition period, effect on tech). Implementation status and any rules are in the codebase; search for "pivot" or "industry" change if present.
