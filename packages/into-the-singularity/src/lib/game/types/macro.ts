// Macro economic type definitions

import type { Industry, MonetaryStandard } from './core';
import type { ActiveEvent, PendingCascade, TradableAsset } from './events';
import type { PolicyDecision, PendingPolicyQuestion } from './policy';

export interface AssetPrices {
    stockIndex: number;
    bondIndex: number;
    gold: number;
    bitcoin: number;
    realEstate: number;
}

export interface MacroHistorySnapshot {
    gdpGrowthRate: number;
    globalGdp: number;
    /** Under Bitcoin standard: GDP in BTC (may be present in history after transition). */
    globalGdpBtc?: number;
    energyThroughputTwPerDay?: number;
    medianHomePriceBtc?: number;
    inflationRate: number;
    unemploymentRate: number;
    interestRate: number;
    debtToGdp: number;
    marketSentiment: number;
    bitcoinAdoption: number;
    fiatConfidence: number;
    btcDeflationRate: number;
    aiWorkforcePercentage: number; // 0-1, percentage of productive workforce that is AI
    assetPrices: AssetPrices;
    companySharePrices: Record<string, number>;
}

export interface MacroHistoryEntry {
    date: Date;
    indicators: MacroHistorySnapshot;
}

export interface GlobalAIPopulation {
    total: number;
    byTier: {
        assistant: number;
        worker: number;
        manager: number;
        executive: number;
    };
}

export interface MacroState {
    // Economic
    gdpGrowthRate: number;
    /** Global GDP in USD (e.g. 100e12 = $100T). Grows exponentially with tech advancement. */
    globalGdp: number;
    /** Under Bitcoin standard: global GDP measured in BTC. May fall over time as deflation outweighs real growth. */
    globalGdpBtc?: number;
    /** Under Bitcoin standard: velocity of money (multiplier). Small upward drift, ceiling. Used in GDP-in-BTC update. */
    velocityOfMoney?: number;
    /** Global energy throughput (TW/day). 2026 baseline ~18; grows with fusion/space. */
    energyThroughputTwPerDay?: number;
    /** Median home price in BTC. Under bitcoin standard can fall with deflation; land scarcity keeps a floor. */
    medianHomePriceBtc?: number;
    inflationRate: number;
    interestRate: number;
    unemploymentRate: number;
    debtToGdp: number;
    laborForce: number;

    // Markets
    assetPrices: AssetPrices;
    /** Initial stock index at game start; used for depressed-stock recovery baseline. */
    initialStockIndex?: number;
    /** Initial gold price at game start; used for inflation-adjusted baseline (fiat/transitional). */
    initialGoldPrice?: number;
    /** Initial bitcoin price at game start; used for inflation-adjusted baseline (fiat/transitional). */
    initialBitcoinPrice?: number;
    /** Initial real estate index at game start; used for inflation-adjusted baseline (fiat/transitional). */
    initialRealEstateIndex?: number;
    marketSentiment: number;
    fearIndex: number;

    // Monetary
    monetaryStandard: MonetaryStandard;
    fiatConfidence: number;
    bitcoinAdoption: number;
    /** Circulating BTC supply (e.g. 19.5e6). Decays slowly to model lost coins. */
    btcCirculatingSupply: number;
    /** Total BTC held by all game companies. Derived each tick, used for supply cap and squeeze logic. */
    companyBtcHoldings?: number;
    /** Smoothed utilization for mean-reversion dampening; only relaxes after sustained selling. Updated daily in MarketUpdater. */
    btcUtilizationSmoothedForMeanReversion?: number;
    btcDeflationRate: number;
    cumulativeInflation: number;
    yearsOnBtcStandard: number;
    /** Set at Bitcoin standard transition. 1 / effectiveBtcPrice. Used to convert dollar constants to BTC once; post-transition logic works in BTC natively. */
    btcPerDollarAtTransition?: number;
    /** Date when Bitcoin standard transition occurred. Used to normalize share price charts and low-price warning baseline. */
    bitcoinStandardTransitionDate?: Date;

    // Tech
    achievedMilestones: string[];
    /** When each global milestone was achieved (ISO date string). Used for minDaysAfterPrereq. */
    achievedMilestoneDates?: Record<string, string>;
    /** Sampled unlock year per milestone (normal around baseUnlockYear). Set when prereqs first met so unlock timing is stable per game. */
    effectiveUnlockYears?: Record<string, number>;
    globalAIPopulation: GlobalAIPopulation;
    aiProductivityGain: number;
    energyCostMultiplier: number;
    /** Per-category multiplier for tech milestone progress (1.0 = baseline, <1 = slower, >1 = faster) */
    techProgressMultiplier: Record<string, number>;

    // Social
    globalPopulation: number;
    /** Multiplier on baseline population growth rate (1.0 = normal; policy can change this). */
    populationGrowthRateMultiplier?: number;
    /** When > 1, demand for human labor exceeds supply; effective salary scales by this so wages rise. */
    humanLaborScarcityMultiplier?: number;
    lifeExpectancy: number;
    ubiAmount: number;
    politicalStability: number;

    // Political
    regulatoryEnvironment: Record<Industry, number>;

    // Industry modifiers (from events); partial so events can set individual industries
    industryTAMModifiers?: Partial<Record<Industry, number>>;

    /** Cumulative stock index multiplier from active black swan events (e.g. 0.85 = -15%). Used for company valuation pass-through. */
    stockIndexEventFactors?: Record<string, number>;

    /** Long-term regime shifts from severe events. Decay over time. Keyed by event ID. */
    structuralRegimeShifts?: Record<
        string,
        {
            decayRate: number;
            remainingYears: number;
            durationYears: number;
            assetMultipliers: Partial<Record<TradableAsset, number>>;
        }
    >;

    // Events
    activeEvents: ActiveEvent[];
    pendingCascades: PendingCascade[];
    /** Event IDs that have ever been triggered (append when event fires; never remove). Defaults to [] if missing. */
    occurredEventIds?: string[];

    // Policy decisions
    policyDecisions: Map<string, PolicyDecision>;
    pendingPolicyQuestions: PendingPolicyQuestion[];

    // Game progress
    yearsElapsed: number;
    singularityReached: boolean;
    /** Set when humanity_wipeout or nuclear_war_extinction fires; game ends with no winner. */
    extinctionReached?: boolean;
    /** When set, the singularity_near event will be triggered on this date (1 week after singularity tech unlock). */
    singularityEventScheduledFor?: Date;

    // Away player (tab closed / disconnected) and boot voting
    awayPlayerId?: string | null;
    awayPlayerName?: string | null;
    awaySince?: number;
    /** Set of player IDs who voted to boot the away player */
    bootVotes?: Set<string>;

    // Tracking for periodic updates
    lastGdpUpdate?: Date; // Quarterly (every 3 months)
    lastInflationUpdate?: Date; // Monthly
    lastUnemploymentUpdate?: Date; // Quarterly (every 3 months)
    lastInterestRateUpdate?: Date; // Every 6 weeks (Fed meetings)
    lastBtcSupplyDecay?: Date; // Annual decay for lost coins

    // Lag effects and expectations
    interestRateHistory: number[]; // Track last 18 months of rates
    effectiveInterestRate: number; // Lagged effect (12-18 month weighted average)
    marketStress: number; // 0-1, high when correlations break down
    expectedInflation: number; // Forward-looking expectation
    expectedInterestRate: number; // Market expectation of future rates
    unemploymentHistory: number[]; // Track last 6 months of unemployment for trend detection
    previousUnemploymentRate: number; // Previous unemployment rate for trend calculation

    // Wealth effect tracking
    aggregateWealth: number; // Aggregate household wealth from asset prices
    previousAggregateWealth: number; // Previous period wealth for change calculation
    wealthChangeRate: number; // Year-over-year wealth change rate (for GDP impact)

    /** Days remaining of elevated volatility for gold/bitcoin (volatility clustering). */
    goldVolatilityClusterRemaining?: number;
    bitcoinVolatilityClusterRemaining?: number;

    /** Trailing 90-day stock index prices for momentum/bubble detection. */
    stockIndexHistory?: number[];
    /** 0-1, rises when momentum + sentiment are high. Reset on burst. */
    bubbleRiskIndex?: number;
    /** Days remaining of post-burst mean reversion (extra drag on stock returns). */
    postBurstRecoveryDays?: number;

    // Dynamic asset correlations
    assetCorrelations: {
        // Correlation matrix between assets (0-1, where 1 = perfect correlation)
        // Values change with market stress: higher stress = higher correlations (everything falls together)
        stockBond: number; // Typically negative, but can become positive during crises
        stockGold: number; // Typically negative (gold as safe haven)
        stockBitcoin: number; // Can be positive (risk-on) or negative (safe haven)
        stockRealEstate: number; // Typically positive
        bondGold: number; // Typically positive (both safe havens)
        bondBitcoin: number; // Typically negative
        bondRealEstate: number; // Typically negative (rates affect both)
        goldBitcoin: number; // Can vary, both alternative assets
        goldRealEstate: number; // Typically low correlation
        bitcoinRealEstate: number; // Typically low correlation
    };
}
