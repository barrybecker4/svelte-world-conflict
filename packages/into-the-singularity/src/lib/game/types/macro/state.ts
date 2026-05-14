import type { BtcGradualRegime, BtcTransitionPath, Industry, MonetaryStandard } from '../core';
import type { ActiveEvent, PendingCascade, TradableAsset } from '../events';
import type { PolicyDecision, PendingPolicyQuestion } from '../policy';
import type { CorporateTaxPolicy } from '../../constants/game/corporateTax';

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
    aiWorkforcePercentage: number;
    /** Present for new snapshots; omitted in older persisted history. */
    aiProductivityGain?: number;
    /** YoY World page; omitted in older persisted history. */
    globalPopulation?: number;
    biologicalHumanPopulation?: number;
    digitalHumanPopulation?: number;
    globalAIPopulationTotal?: number;
    effectiveLifeExpectancy?: number;
    politicalStabilityRaw?: number;
    fearIndex?: number;
    monetaryStandard?: MonetaryStandard;
    assetPrices: AssetPrices;
    companySharePrices: Record<string, number>;
}

export interface MacroHistoryEntry {
    date: Date;
    indicators: MacroHistorySnapshot;
}

export interface PostBtcDriftRegime {
    enabled: boolean;
    startAfterYears: number;
    rampYears: number;
    transitionYear: number;
    assetTargetAnnualDrift: Partial<Record<TradableAsset, number>>;
}

/** AI population counts; whole units at rest after normalize. */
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
    gdpGrowthRate: number;
    /** Nominal GDP in USD; whole units at rest after normalize (see `normalizeMacroWholeUnitFields`). */
    globalGdp: number;
    /** BTC-denominated nominal GDP scale; fractional; not rounded to integer. */
    globalGdpBtc?: number;
    velocityOfMoney?: number;
    energyThroughputTwPerDay?: number;
    medianHomePriceBtc?: number;
    inflationRate: number;
    interestRate: number;
    unemploymentRate: number;
    debtToGdp: number;
    /** Persons; whole units at rest after normalize. */
    laborForce: number;

    assetPrices: AssetPrices;
    initialStockIndex?: number;
    initialGoldPrice?: number;
    initialBitcoinPrice?: number;
    /** Annual BTC volatility baseline for this game (fraction, e.g. 0.73). */
    bitcoinAnnualVolatilityBase?: number;
    /**
     * Scales adoption-driven volatility damping (0 = none, 1 = full `(1 − adoption/200)` effect).
     */
    bitcoinVolatilityAdoptionReduction?: number;
    initialRealEstateIndex?: number;
    marketSentiment: number;
    fearIndex: number;

    monetaryStandard: MonetaryStandard;
    fiatConfidence: number;
    bitcoinAdoption: number;
    btcCirculatingSupply: number;
    companyBtcHoldings?: number;
    /** Max game allocable BTC + preset treasury headroom (`portfolioBtcExcludedFromInGameSupply`); scarcity/utilization denominator. Synced via `refreshBitcoinSupplyLedgerInMacro`. */
    btcSupplyScarcityDenom?: number;
    /** Annualized extra drift from net BTC buy/sell flow; decays daily under fiat/transitional. */
    btcFlowPremiumAnnual?: number;
    btcUtilizationSmoothedForMeanReversion?: number;
    btcDeflationRate: number;
    cumulativeInflation: number;
    yearsOnBtcStandard: number;
    btcPerDollarAtTransition?: number;
    /** Crisis vs gradual milestone path; set when the transition clock starts. */
    btcTransitionPath?: BtcTransitionPath;
    /** When `btcTransitionPath === 'gradual'`, whether the game commits to a dated full standard or a permanent dual-tender anchor. */
    btcGradualRegime?: BtcGradualRegime;
    /** Final `bitcoin_standard` calendar date once the path is scheduled (for UI/AI before the cascade row exists). */
    plannedBitcoinStandardDate?: Date;
    bitcoinStandardTransitionDate?: Date;
    assetPricesAtBtcTransition?: Pick<AssetPrices, 'stockIndex' | 'bondIndex' | 'gold' | 'realEstate'>;
    postBtcDriftRegime?: PostBtcDriftRegime;

    achievedMilestones: string[];
    achievedMilestoneDates?: Record<string, string>;
    globalAIPopulation: GlobalAIPopulation;
    aiProductivityGain: number;
    energyCostMultiplier: number;
    techProgressMultiplier: Record<string, number>;
    /**
     * Multiplies every tech category’s daily global milestone progress (after per-category policy
     * multiplier). Default 1.0; policy uses `macro_delta` / `macro_absolute` like category multipliers.
     */
    globalTechProgressPolicyMultiplier: number;

    /** Persons; whole units at rest after normalize. */
    globalPopulation: number;
    /** Persons; whole units at rest after normalize. */
    biologicalHumanPopulation?: number;
    /** Persons; whole units at rest after normalize. */
    digitalHumanPopulation?: number;
    populationGrowthRateMultiplier?: number;
    humanLaborScarcityMultiplier?: number;
    lifeExpectancy: number;
    /** Whole USD; integer at rest after normalize. */
    ubiAmount: number;
    politicalStability: number;

    regulatoryEnvironment: Record<Industry, number>;
    industryTAMModifiers?: Partial<Record<Industry, number>>;
    stockIndexEventFactors?: Record<string, number>;
    /** Per active black-swan event id: multiplier applied to global tech progress delta (cleaned up when event expires). */
    techProgressEventFactors?: Record<string, number>;
    structuralRegimeShifts?: Record<
        string,
        {
            decayRate: number;
            remainingYears: number;
            durationYears: number;
            assetMultipliers: Partial<Record<TradableAsset, number>>;
        }
    >;

    activeEvents: ActiveEvent[];
    pendingCascades: PendingCascade[];
    occurredEventIds?: string[];

    policyDecisions: Map<string, PolicyDecision>;
    /**
     * Resolved question id → yes/no; never pruned. Used with `getResolvedPolicyOutcome` so dependency
     * checks and event modifiers stay correct after `prunePolicyDecisions` drops old `policyDecisions` rows.
     */
    policyOutcomeLedger?: Map<string, 'yes' | 'no'>;
    /** All policy question ids that have been fully resolved; never pruned (unlike `policyDecisions`). */
    resolvedPolicyQuestionIds?: Set<string>;
    pendingPolicyQuestions: PendingPolicyQuestion[];
    /**
     * Wire-only hint: true while simulation would pause for an unvoted policy (matches
     * `hasUnvotedPendingPolicy` on the server). Clients should prefer this for the cyan banner
     * instead of re-deriving from pending rows + roster (snapshots can be asymmetric).
     */
    policyPauseForHumanVotes?: boolean;

    yearsElapsed: number;
    singularityReached: boolean;
    extinctionReached?: boolean;
    singularityEventScheduledFor?: Date;

    awayPlayerId?: string | null;
    awayPlayerName?: string | null;
    awaySince?: number;
    bootVotes?: Set<string>;

    lastGdpUpdate?: Date;
    lastInflationUpdate?: Date;
    lastUnemploymentUpdate?: Date;
    lastInterestRateUpdate?: Date;
    lastBtcSupplyDecay?: Date;

    interestRateHistory: number[];
    previousInterestRateForMarketPricing?: number;
    effectiveInterestRate: number;
    marketStress: number;
    expectedInflation: number;
    expectedInterestRate: number;
    unemploymentHistory: number[];
    previousUnemploymentRate: number;

    /** Whole USD; integer at rest after normalize. */
    aggregateWealth: number;
    previousAggregateWealth: number;
    wealthChangeRate: number;

    goldVolatilityClusterRemaining?: number;
    bitcoinVolatilityClusterRemaining?: number;
    stockIndexHistory?: number[];
    bubbleRiskIndex?: number;
    postBurstRecoveryDays?: number;

    assetCorrelations: {
        stockBond: number;
        stockGold: number;
        stockBitcoin: number;
        stockRealEstate: number;
        bondGold: number;
        bondBitcoin: number;
        bondRealEstate: number;
        goldBitcoin: number;
        goldRealEstate: number;
        bitcoinRealEstate: number;
    };

    corporateTaxPolicy?: CorporateTaxPolicy;
    corporateTaxRateFlat?: number;
    corporateAnnualBaseFee?: number;
}
