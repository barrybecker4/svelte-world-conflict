# Into the Singularity - Victory, UI & Architecture

## 13. Victory Conditions & Scoring

### 13.1 Game End Triggers

```typescript
function checkGameEnd(macro: MacroState, companies: Company[]): GameEndResult | null {
  // Singularity reached
  if (macro.achievedMilestones.includes('singularity')) {
    return { reason: 'singularity', winners: calculateWinners(companies, macro) };
  }
  
  // Last player standing
  const activePlayers = companies.filter(c => c.status === 'active');
  if (activePlayers.length === 1) {
    return { reason: 'last_standing', winners: [activePlayers[0].id] };
  }
  
  // Time limit (if configured)
  if (macro.gameConfig.endCondition.type === 'timeLimit') {
    if (macro.yearsElapsed >= macro.gameConfig.endCondition.years) {
      return { reason: 'time_limit', winners: calculateWinners(companies, macro) };
    }
  }
  
  // Unanimous vote to end
  if (macro.endGameVotes.every(v => v)) {
    return { reason: 'unanimous_vote', winners: calculateWinners(companies, macro) };
  }
  
  return null;
}
```

### 13.2 Scoring System

```typescript
interface FinalScore {
  playerId: string;
  companyName: string;
  netWorth: number;
  wealthScore: number;                   // log10(netWorth) * 10
  humanityMetrics: HumanityMetrics;
  humanityScore: number;                 // 0-100
  finalScore: number;
  rank: number;
}

interface HumanityMetrics {
  // Positive
  techAcceleration: number;              // First-mover bonuses accumulated
  jobsCreatedNet: number;                // Hiring minus firing
  ubiContributions: number;              // Taxes paid when UBI active
  openResearch: number;                  // Shared tech tree progress
  crisisMitigation: number;              // Helped during black swans
  survivalBonus: number;                 // Made it to singularity
  
  // Negative
  massLayoffs: number;
  workerExploitation: number;
  excessiveLobbying: number;
  crisisProfiteering: number;
}

function calculateHumanityScore(metrics: HumanityMetrics): number {
  const positive = 
    metrics.techAcceleration * 2 +
    Math.min(50, metrics.jobsCreatedNet * 0.001) +
    metrics.ubiContributions * 0.00001 +
    metrics.openResearch * 1 +
    metrics.crisisMitigation * 5 +
    metrics.survivalBonus * 20;
    
  const negative =
    metrics.massLayoffs * 0.002 +
    metrics.workerExploitation * 0.5 +
    metrics.excessiveLobbying * 0.3 +
    metrics.crisisProfiteering * 2;
    
  return Math.max(0, Math.min(100, 50 + positive - negative));
}

function calculateFinalScore(
  company: Company,
  macro: MacroState,
  config: GameConfiguration
): FinalScore {
  const netWorth = calculateNetWorth(company);
  const wealthScore = Math.log10(Math.max(1, netWorth)) * 10;
  const humanityScore = calculateHumanityScore(company.humanityMetrics);
  
  const finalScore = 
    (wealthScore * config.wealthWeight) + 
    (humanityScore * config.humanityWeight);
  
  return {
    playerId: company.id,
    companyName: company.name,
    netWorth,
    wealthScore,
    humanityMetrics: company.humanityMetrics,
    humanityScore,
    finalScore,
    rank: 0,
  };
}
```

### 13.3 Bankruptcy

```typescript
// Triggered when:
// - Cash < 0 AND no available credit
// - Cannot make payroll for 2 consecutive weeks
// - Debt service exceeds 100% of revenue for 4 weeks

// Process:
// 1. Warning notification when approaching
// 2. 7-day grace period to find financing/sell assets
// 3. If not resolved: liquidate at 50% value, pay creditors, eliminate player
// 4. Player can spectate remaining game

// Alternative: Other players can acquire bankrupt company
```

---

## 14. UI/UX Specifications

### 14.1 Screen Layout

```
┌─────────────────────────────────────────────────────────────────┐
│ TOP BAR                                                          │
│ ┌──────────┬───────────────────────┬────────────┬─────────────┐ │
│ │ 📅 Date  │ ⏮⏪ [====⚡====] ⏩⏭ │ 💰 $52.3M  │ 🏆 Rank: 3  │ │
│ │ Mar 2031 │   4.2 days/sec        │ (₿485.2)   │             │ │
│ └──────────┴───────────────────────┴────────────┴─────────────┘ │
└─────────────────────────────────────────────────────────────────┘

┌────────────────┬────────────────────────────────────────────────┐
│ LEFT SIDEBAR   │ MAIN PANEL                                     │
│                │                                                 │
│ 📊 Dashboard   │ [Content based on selection]                   │
│ 💼 Company     │                                                 │
│ 📋 Allocate    │                                                 │
│ 👥 Workforce   │                                                 │
│ 🔬 Research    │                                                 │
│ 📈 Markets     │                                                 │
│ 🤝 Diplomacy   │                                                 │
│ 🏛️ Politics    │                                                 │
│ 🌍 World       │                                                 │
│                │                                                 │
│ ─────────────  │                                                 │
│ EVENT LOG      │                                                 │
│ • AGI unlocked │                                                 │
│ • War started  │                                                 │
│ • BTC +15%     │                                                 │
└────────────────┴────────────────────────────────────────────────┘
```

### 14.2 Key Screens

#### Dashboard
- Company KPIs: Revenue, Costs, Profit, Valuation, Share Price
- Mini charts: Revenue trend, Stock price, Net worth
- Alerts and warnings
- Quick actions

#### Budget Allocation (Weekly)
- Slider-based allocation interface
- Preview of effects
- Hire/fire controls
- Investment order entry
- Loan management

#### Markets
- Price charts (stock index, bonds, gold, BTC, real estate)
- Portfolio view
- Order entry (market/limit)
- Player company valuations

#### World (Macro)
- All macro indicator charts
- Tech milestone timeline
- Active black swan events
- Global AI population

### 14.3 Macro Dashboard Charts

All viewable over 1 week, 1 year, 5 years, or full game:

- Interest rates
- Unemployment
- GDP growth
- Total Debt / Debt to GDP
- Stock market index
- Gold price
- Bitcoin price
- Median home price
- Global population
- Fiat confidence / Bitcoin adoption

### 14.4 Currency Toggle

Global toggle in top bar: `[$ USD]` ↔ `[₿ BTC]`

All monetary values update to selected denomination.

---

## 15. Data Models

### 15.1 Core Types

```typescript
interface GameState {
  config: GameConfiguration;
  macro: MacroState;
  companies: Map<string, Company>;
  events: GameEvent[];
  proposals: Map<string, Proposal>;
  alliances: Alliance[];
  techMilestones: TechMilestone[];
  currentDate: Date;
  tickCount: number;
}

interface MacroState {
  // Economic
  gdpGrowthRate: number;
  inflationRate: number;
  interestRate: number;
  unemploymentRate: number;
  debtToGdp: number;
  laborForce: number;
  
  // Markets
  assetPrices: Record<string, number>;
  marketSentiment: number;
  fearIndex: number;
  
  // Monetary
  monetaryStandard: 'fiat' | 'transitional' | 'bitcoin';
  fiatConfidence: number;
  bitcoinAdoption: number;
  btcDeflationRate: number;
  cumulativeInflation: number;
  yearsOnBtcStandard: number;
  
  // Tech
  achievedMilestones: string[];
  globalAIPopulation: GlobalAIPopulation;
  aiProductivityGain: number;
  energyCostMultiplier: number;
  
  // Social
  globalPopulation: number;
  lifeExpectancy: number;
  ubiAmount: number;
  politicalStability: number;
  
  // Political
  political: PoliticalState;
  regulatoryEnvironment: Record<Industry, number>;
  
  // Events
  activeEvents: ActiveBlackSwanEvent[];
  pendingCascades: PendingCascade[];
  
  // Game progress
  yearsElapsed: number;
  singularityReached: boolean;
}

interface Company {
  id: string;
  name: string;
  founderId: string;
  industry: Industry;
  location: Location;
  status: 'active' | 'bankrupt' | 'acquired';
  
  // Financials
  cash: number;
  creditLine: number;
  totalDebt: number;
  dailyRevenue: number;
  trailingAnnualRevenue: number;
  revenueGrowthRate: number;
  valuation: number;
  sharePrice: number;
  
  // Market position
  marketShare: number;
  productQuality: number;
  brandStrength: number;
  
  // Workforce
  humanEmployees: number;
  aiEmployees: AIEmployeeCounts;
  humanWorkforce: HumanWorkforce;
  
  // Budget & Investments
  weeklyBudget: WeeklyBudget;
  portfolio: Portfolio;
  
  // Tech & Metrics
  techState: CompanyTechState;
  humanityMetrics: HumanityMetrics;
  
  // Time control
  timeVote: number;
}
```

---

## 16. Game Loop

### 16.1 Main Game Loop

The live game uses `GameLoop` in `src/lib/server/game/GameLoop.ts`. Conceptual flow:

```typescript
class GameLoop {
  private state: GameState;
  
  tick(): void {
    const timeRate = this.calculateTimeRate();
    
    for (let i = 0; i < timeRate; i++) {
      this.processDayTick();
    }
    
    this.broadcastStateUpdate();
  }
  
  private processDayTick(): void {
    // 1. Check for black swan events
    processBlackSwanEvents(this.state.macro, this.state.config, this.state.currentDate);
    
    // 2. Update macro economy
    this.updateMacroEconomy();
    
    // 3. Update markets
    this.updateMarkets();
    
    // 4. Update each company
    for (const company of this.state.companies.values()) {
      if (company.status === 'active') {
        this.updateCompany(company);
      }
    }
    
    // 5. Run AI players
    this.runAIPlayers();
    
    // 6. Weekly processing
    if (this.isNewWeek()) {
      this.processWeeklyUpdates();
    }
    
    // 7. Yearly processing
    if (this.isNewYear()) {
      this.processYearlyUpdates();
    }
    
    // 8. Advance date
    this.state.currentDate = addDays(this.state.currentDate, 1);
    
    // 9. Check game end
    const endResult = checkGameEnd(this.state.macro, Array.from(this.state.companies.values()));
    if (endResult) {
      this.endGame(endResult);
    }
  }
}
```

---

## 17. Technical Architecture

### 17.1 System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                      CLIENTS                                 │
│    Browser (Svelte)    │    Browser (Svelte)    │   iPad    │
└────────────────────────┼────────────────────────────────────┘
                         │ WebSocket
┌────────────────────────┼────────────────────────────────────┐
│                 CLOUDFLARE EDGE                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Cloudflare Workers                       │   │
│  │   Matchmaking │ API Worker │ Auth Worker              │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Durable Objects                          │   │
│  │   GameRoom DO         │   MarketEngine DO             │   │
│  │   - Game state        │   - Price calculations        │   │
│  │   - Tick loop         │   - Order matching            │   │
│  │   - AI players        │   - Portfolio tracking        │   │
│  │   - WebSockets        │                               │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Storage                                  │   │
│  │   D1 (SQLite)  │  KV (Cache)  │  R2 (Blobs)          │   │
│  │   - Games      │  - Sessions  │  - Replays           │   │
│  │   - Players    │  - Config    │  - Assets            │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 17.2 Client Structure (Svelte)

```
src/
├── lib/
│   ├── stores/           # Reactive state
│   │   ├── gameState.ts
│   │   ├── company.ts
│   │   ├── macro.ts
│   │   └── markets.ts
│   ├── components/
│   │   ├── layout/
│   │   ├── screens/
│   │   ├── charts/
│   │   └── modals/
│   ├── services/
│   │   ├── websocket.ts
│   │   └── api.ts
│   └── game/
│       ├── types.ts
│       ├── constants.ts
│       └── formulas.ts
└── routes/
    ├── +page.svelte      # Lobby
    └── game/[gameId]/
        └── +page.svelte  # Game view
```

### 17.3 Server Structure (Cloudflare)

```
workers/
├── src/
│   ├── index.ts
│   ├── durable-objects/
│   │   ├── GameRoom.ts
│   │   └── MarketEngine.ts
│   ├── handlers/
│   │   ├── matchmaking.ts
│   │   └── auth.ts
│   └── game/
│       ├── GameLoop.ts
│       ├── MacroEconomy.ts
│       ├── CompanyUpdater.ts
│       ├── MarketUpdater.ts
│       ├── EventProcessor.ts
│       ├── TechTreeManager.ts
│       └── AIDecisionEngine.ts
└── wrangler.toml
```

### 17.4 WebSocket Protocol

```typescript
// Client -> Server
type ClientMessage = 
  | { type: 'join'; gameId: string; playerId: string }
  | { type: 'budget_update'; budget: WeeklyBudget }
  | { type: 'investment_order'; order: InvestmentOrder }
  | { type: 'proposal'; proposal: Proposal }
  | { type: 'proposal_response'; proposalId: string; response: string }
  | { type: 'time_vote'; rate: number }
  | { type: 'chat'; message: string; to?: string };

// Server -> Client
type ServerMessage =
  | { type: 'game_state'; state: GameState }
  | { type: 'state_delta'; delta: Partial<GameState> }
  | { type: 'company_update'; company: Company }
  | { type: 'macro_update'; macro: Partial<MacroState> }
  | { type: 'market_update'; prices: Record<string, number> }
  | { type: 'event'; event: GameEvent }
  | { type: 'notification'; notification: Notification }
  | { type: 'proposal_received'; proposal: Proposal }
  | { type: 'game_end'; result: GameEndResult };
```

### 17.5 AI Player Engine

```typescript
interface AIPersonality {
  type: 'conservative' | 'aggressive' | 'specialist' | 'diversified' | 'chaotic';
  riskTolerance: number;
  techFocus: number;
  btcBias: number;
}

class AIDecisionEngine {
  decide(company: Company, state: GameState): AIDecision {
    const personality = company.aiPersonality;
    
    return {
      budgetAllocation: this.decideBudget(company, state, personality),
      workforceChanges: this.decideWorkforce(company, state, personality),
      investments: this.decideInvestments(company, state, personality),
      proposals: this.decideProposals(company, state, personality),
      timeVote: this.state.config.baseTimeRate,  // AI doesn't affect time
    };
  }
}
```

---

## 18. Implementation Phases

### Phase 1: Core Foundation
- [ ] Project setup (Svelte + Cloudflare)
- [ ] Basic game state management
- [ ] Single-player mode with macro simulation
- [ ] Company creation and basic financials
- [ ] Time progression system

### Phase 2: Economic Simulation
- [ ] Complete revenue/cost model
- [ ] Market simulation (5 assets)
- [ ] Company valuation
- [ ] Investment/trading system
- [ ] Tech tree basics

### Phase 3: Bitcoin Standard
- [ ] Dual currency system
- [ ] Monetary standard transition logic
- [ ] Deflationary economics modeling
- [ ] Currency toggle UI

### Phase 4: Multiplayer
- [ ] WebSocket infrastructure
- [ ] Multiple players in same game
- [ ] Player visibility rules
- [ ] Proposal/negotiation system
- [ ] M&A mechanics

### Phase 5: AI & Events
- [ ] AI player decision engine
- [ ] Black swan event system
- [ ] Cascade effects
- [ ] Political system

### Phase 6: Polish
- [ ] Full UI implementation
- [ ] Tutorial/onboarding
- [ ] Save/resume games
- [ ] Spectator mode
- [ ] Victory screens and scoring
