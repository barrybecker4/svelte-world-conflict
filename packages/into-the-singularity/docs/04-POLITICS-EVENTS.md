# Into the Singularity - Politics, Events & Interactions

## 10. Political System

### 10.1 Election Cycle

```typescript
interface PoliticalState {
  currentPresident: President;
  nextElectionYear: number;
  politicalClimate: number;              // -1 (conservative) to +1 (progressive)
  regulatoryEnvironment: Record<Industry, number>;
}

interface President {
  party: 'republican' | 'democrat';
  policies: PoliticalPolicies;
  yearsRemaining: number;
}

interface PoliticalPolicies {
  aiRegulation: number;                  // 0 (strict) to 1 (laissez-faire)
  corporateTaxRate: number;              // 0.15 - 0.35
  techAntitrust: number;                 // 0 (aggressive) to 1 (permissive)
  ubiSupport: number;                    // 0 (oppose) to 1 (champion)
  climatePolicy: number;                 // 0 (fossil) to 1 (green)
  cryptoPolicy: number;                  // 0 (ban) to 1 (embrace)
}

function generatePresident(party: 'republican' | 'democrat'): President {
  return {
    party,
    policies: {
      aiRegulation: party === 'republican' ? 0.6 + Math.random() * 0.3 : 0.2 + Math.random() * 0.4,
      corporateTaxRate: party === 'republican' ? 0.15 + Math.random() * 0.10 : 0.25 + Math.random() * 0.10,
      techAntitrust: party === 'republican' ? 0.5 + Math.random() * 0.4 : 0.2 + Math.random() * 0.4,
      ubiSupport: party === 'republican' ? 0.1 + Math.random() * 0.3 : 0.4 + Math.random() * 0.4,
      climatePolicy: party === 'republican' ? 0.2 + Math.random() * 0.4 : 0.5 + Math.random() * 0.4,
      cryptoPolicy: 0.3 + Math.random() * 0.5,  // Bipartisan variance
    },
    yearsRemaining: 4,
  };
}
```

### 10.2 Lobbying Effects

```typescript
function calculateLobbyingEffect(
  company: Company,
  lobbyingSpend: number,
  macro: MacroState
): void {
  // Diminishing returns
  const effectiveness = Math.log10(lobbyingSpend + 1) / 10;
  
  // Influence regulatory environment
  const currentReg = macro.regulatoryEnvironment[company.industry];
  const improvement = effectiveness * 0.01;
  macro.regulatoryEnvironment[company.industry] = Math.min(1, currentReg + improvement);
  
  // Track for humanity score
  if (lobbyingSpend > company.weeklyRevenue * 0.1) {
    company.humanityMetrics.corruptionScore += effectiveness * 10;
  }
}
```

### 10.3 Election Simulation

```typescript
function runElection(macro: MacroState, playerInfluence: Map<string, number>): President {
  let democratProbability = 0.5;
  
  // Economy affects incumbent
  if (macro.gdpGrowthRate > 0.03) {
    democratProbability += macro.currentPresident.party === 'democrat' ? 0.1 : -0.1;
  } else if (macro.gdpGrowthRate < 0) {
    democratProbability += macro.currentPresident.party === 'democrat' ? -0.15 : 0.15;
  }
  
  // Unemployment affects incumbent
  if (macro.unemploymentRate > 0.10) {
    democratProbability += macro.currentPresident.party === 'democrat' ? -0.1 : 0.1;
  }
  
  // Player influence
  for (const [playerId, influence] of playerInfluence) {
    democratProbability += influence * 0.05;
  }
  
  democratProbability = Math.max(0.2, Math.min(0.8, democratProbability));
  
  const winner = Math.random() < democratProbability ? 'democrat' : 'republican';
  return generatePresident(winner);
}
```

---

## 11. Black Swan Events

### 11.1 Event Structure

```typescript
interface BlackSwanEvent {
  id: string;
  name: string;
  description: string;
  baseProbability: number;           // Annual probability (0-1)
  prerequisites?: string[];
  severity: 1 | 2 | 3 | 4 | 5;
  duration: EventDuration;
  primaryEffects: EventEffect[];
  secondaryEffects: ConditionalEffect[];
  cascadeTriggers: CascadeTrigger[];
}

type EventDuration = 
  | { type: 'instant' }
  | { type: 'days'; count: number }
  | { type: 'weeks'; count: number }
  | { type: 'months'; count: number }
  | { type: 'years'; count: number };

interface ConditionalEffect {
  probability: number;
  effect: EventEffect;
  description: string;
}

interface CascadeTrigger {
  targetEvent: string;
  probability: number;
  delay: EventDuration;
}
```

### 11.2 Black Swan Events Catalog

#### Financial Events

| Event | Probability | Severity | Effects |
|-------|-------------|----------|---------|
| Flash Crash | 15% | 2 | Stocks -15%, sentiment -30% |
| Financial Crisis | 5% | 5 | Stocks -40%, GDP -5%, unemployment +4%, fiat confidence -15 |
| Sovereign Debt Crisis | 4% | 4 | Bonds -20%, fiat confidence -20, BTC adoption +12 |

#### Geopolitical Events

| Event | Probability | Severity | Effects |
|-------|-------------|----------|---------|
| Major War | 3% | 5 | Stocks -25%, inflation +4%, defense industry +50% |
| Terrorist Attack | 6% | 3 | Stocks -10%, fear +50% |
| Cyberattack | 10% | 3 | Stocks -8%, finance industry -15% |
| Presidential Assassination | 1% | 4 | Stocks -15%, fear +70%, instability |

#### Social Events

| Event | Probability | Severity | Effects |
|-------|-------------|----------|---------|
| Pandemic | 3% | 4 | GDP -8%, biotech +40%, AI adoption +20% |
| Civil Unrest | 8% | 3 | GDP -2%, instability (requires unemployment >15%) |
| Political Instability | 5% | 2 | Instability -40% |
| Authoritarian Rise | 2% | 4 | Regulation -30%, fiat confidence -10 |
| AI Revolt | 2% | 5 | Stocks -30%, AI industry -40% (requires AGI) |

#### Bitcoin-Specific Events

| Event | Probability | Severity | Effects |
|-------|-------------|----------|---------|
| Nation BTC Reserve | 8% | 2 | BTC +30%, adoption +12, fiat confidence -8 |
| Nation BTC Legal Tender | 3% | 3 | BTC +50%, adoption +18, fiat confidence -15 |
| Exchange Hack | 10% | 2 | BTC -20%, adoption -5 |

#### Extraordinary Events

| Event | Probability | Severity | Effects |
|-------|-------------|----------|---------|
| Alien Contact | 0.5% | 5 | Stocks -20%, fear +90%, defense +80% |

### 11.3 Event Processing

```typescript
function processBlackSwanEvents(
  macro: MacroState,
  config: GameConfiguration,
  gameDate: Date
): BlackSwanEvent[] {
  const triggeredEvents: BlackSwanEvent[] = [];
  
  for (const event of BLACK_SWAN_EVENTS) {
    if (macro.activeEvents.some(e => e.id === event.id)) continue;
    
    // Check prerequisites
    if (event.prerequisites && !checkPrerequisites(event.prerequisites, macro)) continue;
    
    // Apply global multiplier
    const adjustedProbability = event.baseProbability * config.blackSwanMultiplier;
    const dailyProbability = adjustedProbability / 365;
    
    if (Math.random() < dailyProbability) {
      triggeredEvents.push(event);
      
      // Apply primary effects
      for (const effect of event.primaryEffects) {
        applyEventEffect(effect, macro);
      }
      
      // Roll secondary effects
      for (const secondary of event.secondaryEffects) {
        if (Math.random() < secondary.probability) {
          applyEventEffect(secondary.effect, macro);
        }
      }
      
      // Queue cascades
      for (const cascade of event.cascadeTriggers) {
        if (Math.random() < cascade.probability) {
          queueCascadeEvent(cascade.targetEvent, cascade.delay, gameDate, macro);
        }
      }
      
      macro.activeEvents.push({
        ...event,
        startDate: gameDate,
        endDate: calculateEndDate(gameDate, event.duration),
      });
    }
  }
  
  return triggeredEvents;
}
```

---

## 12. Player Interactions

### 12.1 Negotiation System

```typescript
interface Proposal {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  type: ProposalType;
  terms: ProposalTerms;
  status: 'pending' | 'accepted' | 'declined' | 'countered' | 'expired';
  createdAt: Date;
  expiresAt: Date;                       // 7 game-days to respond
}

type ProposalType = 
  | 'acquisition'
  | 'stake_purchase'
  | 'alliance'
  | 'joint_venture'
  | 'trade';

interface ProposalTerms {
  // For acquisitions
  acquisitionPrice?: number;
  stockVsCash?: number;                  // 0 = all cash, 1 = all stock
  
  // For stake purchases
  sharesRequested?: number;
  pricePerShare?: number;
  
  // For alliances
  allianceDuration?: number;
  sharedResearch?: boolean;
  nonAggression?: boolean;
  tradeBenefits?: boolean;
  
  // For joint ventures
  contributionSplit?: [number, number];
  revenueSplit?: [number, number];
  
  // For trades
  offering?: TradeItem[];
  requesting?: TradeItem[];
}
```

### 12.2 Proposal Flow

```typescript
function createProposal(
  fromPlayer: Company,
  toPlayer: Company,
  type: ProposalType,
  terms: ProposalTerms
): Proposal {
  const proposal: Proposal = {
    id: generateId(),
    fromPlayerId: fromPlayer.id,
    toPlayerId: toPlayer.id,
    type,
    terms,
    status: 'pending',
    createdAt: new Date(),
    expiresAt: addDays(new Date(), 7),
  };
  
  sendNotification(toPlayer.id, {
    type: 'proposal_received',
    proposal,
  });
  
  return proposal;
}

function respondToProposal(
  proposal: Proposal,
  response: 'accept' | 'decline' | 'counter',
  counterTerms?: ProposalTerms
): void {
  if (response === 'accept') {
    proposal.status = 'accepted';
    executeProposal(proposal);
  } else if (response === 'decline') {
    proposal.status = 'declined';
  } else if (response === 'counter' && counterTerms) {
    proposal.status = 'countered';
    createProposal(
      getCompany(proposal.toPlayerId),
      getCompany(proposal.fromPlayerId),
      proposal.type,
      counterTerms
    );
  }
}
```

### 12.3 M&A Mechanics

```typescript
function executeAcquisition(
  acquirer: Company,
  target: Company,
  terms: ProposalTerms
): void {
  const price = terms.acquisitionPrice!;
  const stockPortion = price * terms.stockVsCash!;
  const cashPortion = price - stockPortion;
  
  // Transfer cash
  acquirer.cash -= cashPortion;
  
  // Issue new shares if stock portion
  if (stockPortion > 0) {
    const newShares = stockPortion / acquirer.sharePrice;
    acquirer.ownershipMap.set(target.founderId, newShares);
  }
  
  // Merge companies
  acquirer.humanEmployees += target.humanEmployees;
  acquirer.aiEmployees = mergeAIEmployees(acquirer.aiEmployees, target.aiEmployees);
  acquirer.cash += target.cash;
  acquirer.portfolio = mergePortfolios(acquirer.portfolio, target.portfolio);
  
  // Transfer tech progress
  for (const [milestone, progress] of target.techState.milestoneProgress) {
    const current = acquirer.techState.milestoneProgress.get(milestone) || 0;
    acquirer.techState.milestoneProgress.set(milestone, Math.max(current, progress));
  }
  
  // Eliminate target
  target.status = 'acquired';
  target.acquiredBy = acquirer.id;
}
```

### 12.4 Player Information Visibility

| Information | Visibility |
|-------------|------------|
| Company name, industry, location | Public |
| Stock price (valuation / 1M) | Public |
| Market cap / valuation | Public |
| Revenue (trailing) | Public |
| Employee count (human + AI) | Public |
| Cash on hand | **Hidden** |
| Debt levels | **Hidden** |
| Budget allocations | **Hidden** |
| Tech tree progress | Partially visible (major unlocks announced) |
| Investment portfolio | **Hidden** |

During negotiations, players can choose to reveal specific information.
