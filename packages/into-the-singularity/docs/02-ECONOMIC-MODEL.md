# Into the Singularity - Economic Model

## 5. Economic Model

### 5.1 Company Financial State

```typescript
interface CompanyFinancials {
  // Cash & Liquidity
  cash: number;
  creditLine: number;
  creditUsed: number;
  
  // Revenue tracking
  dailyRevenue: number;
  weeklyRevenue: number;
  trailingAnnualRevenue: number;
  revenueGrowthRate: number;
  
  // Cost tracking
  dailyCosts: DailyCosts;
  weeklyBudget: WeeklyBudget;
  
  // Valuation
  marketCap: number;
  sharePrice: number;            // marketCap / 1,000,000
  
  // Performance
  profitMargin: number;
  netWorth: number;
}

interface DailyCosts {
  payroll: number;
  aiServices: number;
  infrastructure: number;
  debtService: number;
  rdSpend: number;
  marketingSpend: number;
  lobbyingSpend: number;
  total: number;
}
```

### 5.2 Weekly Budget Allocation

```typescript
interface WeeklyBudget {
  // Discretionary spending (percentages)
  rdPercent: number;                     // 0-100
  marketingPercent: number;
  lobbyingPercent: number;
  
  // Workforce changes
  hiringPlan: {
    humans: number;                      // Positive = hire, negative = fire
    aiAssistants: number;
    aiWorkers: number;
    aiManagers: number;
    aiExecutives: number;
  };
  
  // Investment orders
  investmentOrders: InvestmentOrder[];
  
  // Financing
  loanRequest: number;
  loanRepayment: number;
}

interface InvestmentOrder {
  asset: TradableAsset;
  type: 'market' | 'limit';
  side: 'buy' | 'sell';
  amount: number;
  limitPrice?: number;
}
```

### 5.3 Revenue Calculation

```typescript
function calculateDailyRevenue(
  company: Company,
  macro: MacroState,
  gameDate: Date
): number {
  const industry = INDUSTRIES[company.industry];
  const location = LOCATIONS[company.location];
  
  // Base revenue from market share
  const currentTAM = calculateCurrentTAM(company.industry, macro);
  const baseRevenue = (company.marketShare / 100) * currentTAM;
  
  // Quality multiplier (from R&D): 0.5x - 1.5x
  const qualityMultiplier = 0.5 + (company.productQuality / 100);
  
  // Brand multiplier (from marketing): 0.7x - 1.3x
  const brandMultiplier = 0.7 + (company.brandStrength / 100) * 0.6;
  
  // Economic conditions: ~0.9x - 1.1x
  const economyMultiplier = 1 + (macro.gdpGrowthRate / 100);
  
  // Location bonus
  const locationMultiplier = location.revenueMultiplier;
  const industryBonus = location.industryBonuses[company.industry] || 0;
  const totalLocationMultiplier = locationMultiplier * (1 + industryBonus);
  
  // Daily variance
  const randomFactor = 0.95 + Math.random() * 0.1;
  
  // Monetary standard adjustment
  let standardMultiplier = 1.0;
  if (macro.monetaryStandard === 'bitcoin') {
    standardMultiplier = 1 - macro.btcDeflationRate;
  }
  
  const annualRevenue = baseRevenue 
    * qualityMultiplier 
    * brandMultiplier 
    * economyMultiplier 
    * totalLocationMultiplier
    * standardMultiplier;
  
  return (annualRevenue / 365) * randomFactor;
}
```

### 5.3.1 Market Share (Dynamic)

Market share is each company's percentage of the **total** market in its industry (including non-player competitors). 
It is updated **weekly** (at the end of the weekly budget cycle) based on performance, so that stronger companies gain share 
and weaker ones lose it.

- **Rest of market**: The industry is modeled as having many other companies; these are aggregated into a single synthetic "rest of market" competitor with a fixed competitiveness score. Player companies collectively hold a fraction of the market; the remainder is held by "rest." New companies start with 0.01% market share and can grow by outperforming the rest of the market.
- **Drivers**: Product quality, brand strength, revenue growth rate, profit margin, and tech advantage all feed into a competitiveness score. Target shares are proportional to score across **players plus rest of market**; only player shares are stored and updated.
- **Per industry**: Only **active** companies in the same industry are included; the sum of their market shares is less than 100% (the remainder is rest of market). Bankrupt companies are excluded.
- **Floor**: No active company's market share may fall below 0.01%, so every player keeps a minimal slice and can recover.
- **Cap**: No single company may exceed a per-company maximum (e.g. 30–50%). The cap is lower in well-regulated industries (`regulatoryEnvironment`), so regulated sectors tend to have a handful of major players rather than a monopoly.

### 5.4 Cost Calculation

```typescript
function calculateDailyCosts(company: Company, macro: MacroState): DailyCosts {
  const location = LOCATIONS[company.location];
  
  // === PAYROLL (Human) ===
  const baseAnnualSalary = 100_000 * location.costMultiplier;
  let humanPayroll = company.humanEmployees * baseAnnualSalary;
  
  if (macro.monetaryStandard === 'fiat') {
    humanPayroll *= (1 + macro.cumulativeInflation);
  } else {
    // Bitcoin standard: nominal wages decline
    humanPayroll *= Math.pow(1 - macro.btcDeflationRate, macro.yearsOnBtcStandard);
  }
  
  // High unemployment = wage pressure down
  const unemploymentDiscount = 1 - (macro.unemploymentRate * 0.3);
  humanPayroll *= Math.max(0.7, unemploymentDiscount);
  
  // === AI SERVICES ===
  const aiCosts = calculateAICosts(company.aiEmployees, macro);
  
  // === INFRASTRUCTURE ===
  const infraPerEmployee = 10_000 * location.costMultiplier;
  const totalHeadcount = company.humanEmployees + (company.totalAIEmployees * 0.1);
  const infrastructure = totalHeadcount * infraPerEmployee;
  
  // === DEBT SERVICE ===
  const effectiveRate = macro.interestRate + company.creditSpread;
  const annualDebtService = company.totalDebt * effectiveRate;
  
  // === DISCRETIONARY (from weekly budget, /7 for daily) ===
  const weeklyDiscretionary = calculateDiscretionaryBudget(company);
  
  return {
    payroll: humanPayroll / 365,
    aiServices: aiCosts / 30,
    infrastructure: infrastructure / 365,
    debtService: annualDebtService / 365,
    rdSpend: weeklyDiscretionary * (company.weeklyBudget.rdPercent / 100) / 7,
    marketingSpend: weeklyDiscretionary * (company.weeklyBudget.marketingPercent / 100) / 7,
    lobbyingSpend: weeklyDiscretionary * (company.weeklyBudget.lobbyingPercent / 100) / 7,
    total: 0,  // Sum of above
  };
}
```

### 5.5 Global GDP

Global GDP is tracked as a level metric (in USD, e.g. $100T baseline). It grows exponentially with technological advancement:

- **Quarterly update**: `globalGdp *= (1 + gdpGrowthRate * 0.25 * techBoost * milestoneBoost)`
- **Tech boost**: AI productivity amplifies growth by up to 50% (`1 + aiProductivityGain * 0.5`)
- **Milestone boost**: Each achieved tech milestone (fusion, AGI, etc.) adds ~1% growth amplification
- **Exponential regime**: After AGI, quarterly level growth gets a 1.1x multiplier; after ASI, 1.2x (so level growth accelerates further in the singularity era)

This ensures global GDP reflects the exponential trajectory from AI, fusion energy, and other tech unlocks.

**Technology bias on growth rate.** The annual GDP growth *rate* is biased upward by technological advancement (milestones and game years), 
so more tech tends to yield higher trend growth. AI productivity gain also contributes more strongly to the rate. 
Technological advancement (milestones, time, AI) biases growth upward while events and macro conditions (unemployment, interest rates, wealth shocks) 
can still cause downturns.

**Dynamic growth rate cap.** The annual GDP growth *rate* is not fixed at 10%. Its maximum allowed value scales with:

- **Base cap**: 10%
- **AI workforce share**: When most of the productive workforce is AI, the cap rises (e.g. up to +40% at 100% AI workforce)
- **Key milestones**: Each of proto_agi, agi, asi, energy_free, singularity adds to the cap (e.g. up to ~60% from all five)

So 10% becomes normal mid-game, and 50–100%+ is possible in the singularity era, excluding black-swan shocks.

**Tech-dependent growth floor.** The minimum allowed growth rate is -5% when there is no tech progress. 
As achieved milestones and game years increase, the floor rises (capped at 1%), so in normal conditions growth is more often positive. Severe events can still cause recessions.

**Unemployment cap.** The maximum unemployment rate in the simulation is not fixed at 50%. It scales with AI workforce share: 50% when the human workforce dominates, and up to 95% when AI does most or all jobs. So in the singularity era, unemployment can reach 95%+ as human labor is displaced.

### 5.6 Company Valuation

```typescript
function calculateValuation(company: Company, macro: MacroState): number {
  const annualRevenue = company.trailingAnnualRevenue;
  const basePSRatio = getIndustryPSRatio(company.industry, macro);
  
  // Growth premium: 0.5x - 3x
  const growthPremium = Math.max(0.5, Math.min(3, 1 + company.revenueGrowthRate * 2));
  
  // Profitability factor
  const profitFactor = company.profitMargin > 0 ? 1.2 : 0.8;
  
  // Tech leadership premium
  const techAdvantage = calculateTechAdvantage(company, macro);
  const techPremium = 1 + (techAdvantage * 0.5);
  
  // Market sentiment
  const sentimentFactor = 1 + (macro.marketSentiment * 0.3);
  
  // Monetary standard: P/E compression under Bitcoin
  let standardAdjustment = 1.0;
  if (macro.monetaryStandard === 'bitcoin') {
    standardAdjustment = 0.25;  // 20x → 5x P/S ratio
  } else if (macro.monetaryStandard === 'transitional') {
    standardAdjustment = 0.6;
  }
  
  return annualRevenue 
    * basePSRatio 
    * growthPremium 
    * profitFactor
    * techPremium
    * sentimentFactor
    * standardAdjustment;
}
```

---

## 6. Monetary Systems: Fiat vs Bitcoin Standard

### 6.1 Core Concept

The game models a potential transition from fiat currency to a Bitcoin standard. This fundamentally changes economic behavior and strategy.

### 6.2 Monetary System State

```typescript
interface MonetarySystem {
  standard: 'fiat' | 'transitional' | 'bitcoin';
  fiatConfidence: number;                // 0-100, starts ~95
  bitcoinAdoption: number;               // 0-100, starts ~1
  btcCirculatingSupply: number;          // ~19.5M, decays ~0.5%/yr (lost coins)
  btcPriceInFiat: number;
  btcDeflationRate: number;              // Annual purchasing power gain
  yearsOnBtcStandard: number;
  cumulativeInflation: number;
}

function determineMonetaryStandard(system: MonetarySystem): 'fiat' | 'transitional' | 'bitcoin' {
  if (system.bitcoinAdoption > 60 && system.fiatConfidence < 40) {
    return 'bitcoin';
  } else if (system.bitcoinAdoption > 30 || system.fiatConfidence < 60) {
    return 'transitional';
  }
  return 'fiat';
}
```

### 6.3 Bitcoin Wealth-Share Model

As Bitcoin adoption grows, its share of global wealth grows proportionally. With fixed (or shrinking) supply, price must rise:

- **Target market cap** = `globalWealth * (bitcoinAdoption / 100)` where globalWealth = globalGdp * 4
- **Target price** = target market cap / circulating supply
- **Supply decay**: btcCirculatingSupply decays ~0.5%/year to model lost keys
- **Return anchor**: Bitcoin returns are pulled toward target price; when below target, positive adjustment; when above, mean reversion. Preserves short-term volatility while creating long-term drift toward adoption-implied value.

### 6.4 Events That Shift the Balance

```typescript
const MONETARY_SHIFT_EVENTS = {
  // Fiat confidence drops
  hyperinflation_crisis: { fiatConfidence: -25, bitcoinAdoption: +15 },
  currency_crisis: { fiatConfidence: -15, bitcoinAdoption: +10 },
  sovereign_debt_crisis: { fiatConfidence: -12, bitcoinAdoption: +8 },
  bank_failures_cascade: { fiatConfidence: -15, bitcoinAdoption: +10 },
  qe_announcement: { fiatConfidence: -5, bitcoinAdoption: +3 },
  
  // Bitcoin adoption rises
  nation_adopts_btc_reserve: { fiatConfidence: -8, bitcoinAdoption: +12 },
  nation_btc_legal_tender: { fiatConfidence: -10, bitcoinAdoption: +15 },
  major_corp_btc_treasury: { fiatConfidence: -3, bitcoinAdoption: +5 },
  etf_inflows_surge: { fiatConfidence: -2, bitcoinAdoption: +4 },
  
  // Counter-events
  major_exchange_hack: { fiatConfidence: +3, bitcoinAdoption: -8 },
  regulatory_crackdown: { fiatConfidence: +5, bitcoinAdoption: -10 },
  btc_protocol_vulnerability: { fiatConfidence: +5, bitcoinAdoption: -15 },
};
```

### 6.5 Economic Behavior Under Bitcoin Standard

| Aspect | Fiat Standard | Bitcoin Standard |
|--------|---------------|------------------|
| **Inflation/Deflation** | 2-8% annual inflation | 5-15% annual deflation (purchasing power gain) |
| **Nominal wages** | Increase over time | Decrease over time (real purchasing power stable) |
| **Prices** | Generally rise | Generally fall |
| **Saving incentive** | Penalized (money loses value) | Rewarded (money gains value) |
| **Borrowing** | Common, encouraged | Rare, expensive in real terms |
| **Interest rates** | Low real rates | High real rates (must beat BTC appreciation) |
| **Equity valuations** | High P/E (20x+) | Low P/E (3-5x) - dividends matter more |
| **Real estate** | Inflation hedge, appreciates | No longer store of value, depreciates in BTC terms |
| **Venture capital** | Common, equity-based | Rare, profit-sharing models |
| **Government spending** | Debt-financed possible | Tax-financed only (can't print) |

### 6.6 Lending & Borrowing Mechanics

```typescript
function calculateLoanCost(
  loanAmount: number,
  nominalInterestRate: number,
  macro: MacroState
): LoanAnalysis {
  if (macro.monetaryStandard === 'fiat') {
    // Real cost = nominal rate - inflation
    const realCost = nominalInterestRate - macro.inflationRate;
    return {
      nominalRate: nominalInterestRate,
      realCost: realCost,
      attractive: realCost < 0.05,
    };
  } else {
    // Bitcoin standard: real cost = nominal rate + BTC appreciation
    // If BTC appreciates 10%/year and loan is 5%, real cost is 15%
    const realCost = nominalInterestRate + macro.btcDeflationRate;
    return {
      nominalRate: nominalInterestRate,
      realCost: realCost,
      attractive: false,  // Almost never attractive
    };
  }
}

// Credit availability shrinks dramatically under Bitcoin standard
function calculateCreditAvailability(company: Company, macro: MacroState): number {
  const baseCreditLine = STARTING_TIERS[company.tier].creditLimit;
  
  if (macro.monetaryStandard === 'fiat') {
    return baseCreditLine * (company.valuation / 10_000_000);
  } else {
    // Only available with high collateral
    return baseCreditLine * 0.1 * (company.btcReserves / company.valuation);
  }
}
```

### 6.7 Wage Dynamics Under Bitcoin Standard

```typescript
function calculateWageNegotiation(
  currentWage: number,
  macro: MacroState,
  workerMorale: number
): WageOutcome {
  if (macro.monetaryStandard === 'fiat') {
    const expectedRaise = macro.inflationRate + 0.02;
    return {
      newWage: currentWage * (1 + expectedRaise),
      difficulty: 'normal',
    };
  } else {
    // Workers accept nominal cuts because purchasing power is stable
    const expectedCut = macro.btcDeflationRate * 0.8;
    const resistance = (100 - workerMorale) / 100;
    const actualCut = expectedCut * (1 - resistance * 0.5);
    
    return {
      newWage: currentWage * (1 - actualCut),
      difficulty: workerMorale > 70 ? 'easy' : 'hard',
      attritionRisk: resistance > 0.5 ? 'high' : 'low',
    };
  }
}
```

### 6.8 Currency Display Toggle

All monetary values can be displayed in fiat or Bitcoin:

```typescript
interface CurrencyDisplay {
  mode: 'fiat' | 'bitcoin';
  
  format(amountInFiat: number, btcPrice: number): string {
    if (this.mode === 'fiat') {
      return formatUSD(amountInFiat);
    } else {
      return `₿${(amountInFiat / btcPrice).toFixed(8)}`;
    }
  }
  
  formatDual(amountInFiat: number, btcPrice: number): string {
    return `${formatUSD(amountInFiat)} (₿${(amountInFiat / btcPrice).toFixed(4)})`;
  }
}
```

---

## 7. Markets & Trading

### 7.1 Tradeable Assets

```typescript
type TradableAsset = 
  | 'stock_index'
  | 'bond_index'
  | 'gold'
  | 'bitcoin'
  | 'real_estate'
  | { type: 'player_company'; playerId: string };

const ASSET_CONFIGS = {
  stock_index: {
    name: 'Global Stock Index',
    volatility: 0.15,
    baseReturn: 0.07,
    drivers: ['gdp_growth', 'interest_rates', 'sentiment', 'ai_productivity'],
  },
  bond_index: {
    name: 'Bond Index',
    volatility: 0.05,
    baseReturn: (macro) => macro.interestRate,
    drivers: ['interest_rates', 'inflation', 'credit_risk'],
  },
  gold: {
    name: 'Gold',
    volatility: 0.12,
    baseReturn: 0,
    drivers: ['inflation', 'fear', 'fiat_confidence', 'real_rates'],
  },
  bitcoin: {
    name: 'Bitcoin',
    volatility: 0.60,  // Decreases with adoption
    baseReturn: (macro) => macro.bitcoinAdoption * 0.01,
    drivers: ['adoption', 'fiat_confidence', 'regulatory', 'halving_cycle', 'ai_productivity'],
  },
  real_estate: {
    name: 'Real Estate Index',
    volatility: 0.08,
    baseReturn: 0.03,
    drivers: ['interest_rates', 'population', 'income_growth', 'btc_standard'],
  },
};
```

### 7.2 Player Company Shares

Each player company has 1,000,000 shares outstanding:

```typescript
interface CompanyShares {
  totalShares: 1_000_000;
  sharePrice: number;                    // valuation / 1,000,000
  ownershipMap: Map<PlayerId, number>;
  founderShares: number;
  availableForPurchase: number;
}
```

### 7.3 Order Types

- **Market Order:** Execute immediately at current price
- **Limit Order:** Execute when price hits target
