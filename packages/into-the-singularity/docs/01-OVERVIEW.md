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

### 2.1 Game Creation Settings (Host Configurable)

```typescript
interface GameConfiguration {
  // Basic settings
  maxPlayers: number;                    // 2-100
  aiPlayerCount: number;                 // 0 to (maxPlayers - 1)
  aiDifficulty: 'easy' | 'medium' | 'hard';
  
  // Time settings
  startDate: Date;                       // Default: current real-world date
  endCondition: EndCondition;
  baseTimeRate: number;                  // 0-10 game-days per real second (0.1 precision)
  
  // Economic settings
  startingTier: 'seed' | 'seriesA' | 'established';
  startingCapitalRange: [number, number];
  startingEmployeeRange: [number, number];
  
  // Asset starting prices (defaults to real-world approximate values)
  initialAssetPrices: {
    stockIndex: number;                  // Default: ~5000
    bondIndex: number;                   // Default: 100
    goldPerOz: number;                   // Default: ~2800
    bitcoinPrice: number;                // Default: ~100000
    realEstateIndex: number;             // Default: 400
  };
  
  // Event settings
  blackSwanMultiplier: number;           // 0.0 - 1.0, default 1.0
  
  // Victory settings
  wealthWeight: number;                  // 0.0 - 1.0, default 0.7
  humanityWeight: number;                // 0.0 - 1.0, default 0.3
}

type EndCondition = 
  | { type: 'singularity' }
  | { type: 'lastPlayerStanding' }
  | { type: 'timeLimit'; years: number }
  | { type: 'any' };
```

### 2.2 Per-Player Settings (At Game Join)

```typescript
interface PlayerSetup {
  companyName: string;
  industry: Industry;
  location: Location;
  // Starting capital and employees determined by game config tier
}
```

## 3. Time System

| Property | Value |
|----------|-------|
| Base unit | 1 game-day |
| Start date | Current real-world date |
| Rate | 0-10 game-days per real second (configurable, 0.1 step) |
| Player influence | Human players vote via slider (0-10); actual rate = mean of human votes |
| Pause | All humans set slider to 0 → time stops |

```typescript
interface TimeControl {
  baseRate: number;
  playerVotes: Map<PlayerId, number>;
  
  calculateActualRate(): number {
    const humanVotes = Array.from(this.playerVotes.values());
    if (humanVotes.length === 0) return this.baseRate;
    return humanVotes.reduce((a, b) => a + b, 0) / humanVotes.length;
  }
}
```

Budget allocations take effect at the start of each game-week. If a player doesn't update their allocations, previous week's allocations carry forward.

**Strategic implications:**
- During negotiations, players naturally slow time to think
- Slowing time signals "something important is happening"
- AI players do not influence time rate
- Weekly budget allocations take effect at start of each game-week

---

## 4. Company Setup

### 4.1 Industries

```typescript
type Industry = 
  | 'ai_ml'           // AI/Machine Learning
  | 'robotics'        // Robotics & Automation
  | 'biotech'         // Biotechnology & Pharma
  | 'energy'          // Energy (traditional, renewable, fusion)
  | 'finance'         // Financial Services
  | 'semiconductors'  // Hardware & Chips
  | 'consumer_tech'   // Consumer Technology
  | 'defense';        // Defense & Government Contracting

interface IndustryConfig {
  name: string;
  baseTAM: number;                       // Initial total addressable market
  baseMargin: number;                    // Typical profit margin (0-1)
  techTreeStart: TechNode[];
  volatility: number;
  regulatoryExposure: number;
}

const INDUSTRIES: Record<Industry, IndustryConfig> = {
  ai_ml: {
    name: 'AI & Machine Learning',
    baseTAM: 500_000_000_000,
    baseMargin: 0.25,
    techTreeStart: ['advanced_llms'],
    volatility: 0.3,
    regulatoryExposure: 0.7,
  },
  robotics: {
    name: 'Robotics & Automation',
    baseTAM: 200_000_000_000,
    baseMargin: 0.20,
    techTreeStart: ['industrial_robots'],
    volatility: 0.25,
    regulatoryExposure: 0.4,
  },
  biotech: {
    name: 'Biotechnology',
    baseTAM: 800_000_000_000,
    baseMargin: 0.30,
    techTreeStart: ['gene_editing_basics'],
    volatility: 0.35,
    regulatoryExposure: 0.8,
  },
  energy: {
    name: 'Energy',
    baseTAM: 3_000_000_000_000,
    baseMargin: 0.15,
    techTreeStart: ['renewables'],
    volatility: 0.20,
    regulatoryExposure: 0.6,
  },
  finance: {
    name: 'Financial Services',
    baseTAM: 1_500_000_000_000,
    baseMargin: 0.22,
    techTreeStart: ['digital_payments'],
    volatility: 0.25,
    regulatoryExposure: 0.9,
  },
  semiconductors: {
    name: 'Semiconductors',
    baseTAM: 600_000_000_000,
    baseMargin: 0.35,
    techTreeStart: ['advanced_chips'],
    volatility: 0.30,
    regulatoryExposure: 0.5,
  },
  consumer_tech: {
    name: 'Consumer Technology',
    baseTAM: 1_000_000_000_000,
    baseMargin: 0.18,
    techTreeStart: ['mobile_apps'],
    volatility: 0.20,
    regulatoryExposure: 0.3,
  },
  defense: {
    name: 'Defense & Aerospace',
    baseTAM: 400_000_000_000,
    baseMargin: 0.12,
    techTreeStart: ['defense_contracts'],
    volatility: 0.10,
    regulatoryExposure: 0.95,
  },
};
```

### 4.2 Locations

```typescript
type Location = 
  | 'san_francisco' | 'austin' | 'new_york' | 'shenzhen'
  | 'london' | 'singapore' | 'berlin' | 'dubai';

interface LocationConfig {
  name: string;
  costMultiplier: number;                // 0.7 - 1.4
  talentMultiplier: number;              // 0.8 - 1.3
  revenueMultiplier: number;             // 0.9 - 1.1
  taxRate: number;                       // 0.0 - 0.4
  regulatoryFriction: number;            // 0.0 - 1.0
  industryBonuses: Partial<Record<Industry, number>>;
}

const LOCATIONS: Record<Location, LocationConfig> = {
  san_francisco: {
    name: 'San Francisco',
    costMultiplier: 1.4,
    talentMultiplier: 1.3,
    revenueMultiplier: 1.1,
    taxRate: 0.30,
    regulatoryFriction: 0.6,
    industryBonuses: { ai_ml: 0.2, consumer_tech: 0.15 },
  },
  austin: {
    name: 'Austin',
    costMultiplier: 1.0,
    talentMultiplier: 1.1,
    revenueMultiplier: 1.0,
    taxRate: 0.20,
    regulatoryFriction: 0.3,
    industryBonuses: { semiconductors: 0.1 },
  },
  new_york: {
    name: 'New York',
    costMultiplier: 1.3,
    talentMultiplier: 1.2,
    revenueMultiplier: 1.1,
    taxRate: 0.32,
    regulatoryFriction: 0.5,
    industryBonuses: { finance: 0.25 },
  },
  shenzhen: {
    name: 'Shenzhen',
    costMultiplier: 0.7,
    talentMultiplier: 1.1,
    revenueMultiplier: 0.95,
    taxRate: 0.25,
    regulatoryFriction: 0.7,
    industryBonuses: { semiconductors: 0.2, robotics: 0.15 },
  },
  london: {
    name: 'London',
    costMultiplier: 1.2,
    talentMultiplier: 1.15,
    revenueMultiplier: 1.05,
    taxRate: 0.28,
    regulatoryFriction: 0.5,
    industryBonuses: { finance: 0.15, biotech: 0.1 },
  },
  singapore: {
    name: 'Singapore',
    costMultiplier: 1.1,
    talentMultiplier: 1.0,
    revenueMultiplier: 1.05,
    taxRate: 0.17,
    regulatoryFriction: 0.2,
    industryBonuses: { finance: 0.1 },
  },
  berlin: {
    name: 'Berlin',
    costMultiplier: 0.9,
    talentMultiplier: 1.1,
    revenueMultiplier: 0.95,
    taxRate: 0.30,
    regulatoryFriction: 0.6,
    industryBonuses: { robotics: 0.1 },
  },
  dubai: {
    name: 'Dubai',
    costMultiplier: 1.0,
    talentMultiplier: 0.9,
    revenueMultiplier: 0.9,
    taxRate: 0.0,
    regulatoryFriction: 0.2,
    industryBonuses: { energy: 0.1 },
  },
};
```

### 4.3 Starting Tiers

```typescript
const STARTING_TIERS = {
  seed: {
    capitalRange: [1_000_000, 5_000_000],
    employeeRange: [10, 50],
    creditLimit: 500_000,
  },
  seriesA: {
    capitalRange: [5_000_000, 20_000_000],
    employeeRange: [50, 200],
    creditLimit: 5_000_000,
  },
  established: {
    capitalRange: [20_000_000, 100_000_000],
    employeeRange: [200, 1000],
    creditLimit: 50_000_000,
  },
};
```

### 4.4 Industry Pivot

Players can change industries mid-game:
- **Cost:** 20% of current company valuation
- **Transition period:** 6 months (reduced revenue)
- **Effect:** Lose industry-specific tech progress, gain new starting position
