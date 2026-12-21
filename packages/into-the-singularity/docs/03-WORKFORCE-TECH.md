# Into the Singularity - Workforce & Technology

## 8. Workforce & AI Employees

### 8.1 Human Employees

Human workforce state (count, average salary) is on **`Company`** and **`HumanWorkforce`** in **`src/lib/game/types/company.ts`**. Count and salary updates: **`src/lib/server/game/WorkforceProcessor.ts`**.

### 8.2 AI Employee Tiers

AI tier types (`AITier`), config (name, availableFrom, matureFrom, cost, humanEquivalent, reliability, capabilities), and cost-over-time formula are in **`src/lib/game/constants/gameConfig.ts`** (`AI_TIERS`, `AITierConfig`, `getAIMonthlyCost`). **`src/lib/game/types/company.ts`** has `AIEmployeeCounts` and company-level AI counts.

### 8.3 Workforce Productivity

Productivity aggregation (humans + AI by tier, reliability, equivalents) is in **`src/lib/game/company/formulas.ts`** and **`src/lib/server/game/WorkforceProcessor.ts`**. **`src/lib/game/company/CorporateCalculator.ts`** uses workforce and costs for company updates.

### 8.4 Global AI Population

Global AI population and its effect on macro (e.g. GDP, displacement) are in **`src/lib/game/macro/macroEconomy.ts`** (`updateGlobalAIPopulation` and related).

---

## 9. Tech Tree & Milestones

### 9.1 Tech Milestone Structure

`TechMilestone`, `TechEffect`, and `TechCategory` are defined in **`src/lib/game/techTree/techTreeMilestones.ts`**. Effect types and application: **`src/lib/game/events/eventEffectHandlers.ts`** (industry TAM, etc.) and **`src/lib/game/techTree/techTree.ts`**.

### 9.2 Tech Milestones Catalog

The full list of milestones (AI, robotics, energy, biotech, neurotech, quantum, space, economic) with ids, names, prerequisites, and effects is the single source of truth in **`src/lib/game/techTree/techTreeMilestonesData.ts`** (`TECH_MILESTONES`), re-exported from **`src/lib/game/techTree/techTreeMilestones.ts`**. Calendar timing comes from difficulty, wait floors, and shared progress pacing in **`techProgress.ts`** / **`techTree.ts`** — default (`none`) runs target a median singularity near **2037**, with software/science/math faster than space colonization.

### 9.3 Player R&D Investment

Company tech state (cumulative R&D, efficiency, milestone progress, unlocked milestones, first-mover bonuses, R&D focus) is in **`src/lib/game/types/company.ts`** (`CompanyTechState`). R&D application and patent unlocks: **`src/lib/game/patents/patents.ts`**, **`src/lib/game/company/companyInit.ts`**, and **`src/lib/server/game/WeeklyUpdateProcessor.ts`** or equivalent. Industry-specific patent sequences: **`src/lib/game/patents/patents.ts`** (`PATENTS_BY_INDUSTRY`, `getPatentsForIndustry`).

### 9.4 Global Tech Advancement

Global milestone progress and unlock logic are in **`src/lib/game/techTree/techTree.ts`** (`advanceGlobalTech`, `getMilestone`). The game loop calls these from **`src/lib/server/game/GameLoop.ts`**.
