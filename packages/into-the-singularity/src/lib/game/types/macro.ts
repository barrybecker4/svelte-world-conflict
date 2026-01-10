// Macro economic type definitions

import type { Industry, MonetaryStandard } from './core';
import type { ActiveEvent, PendingCascade } from './events';

export interface MacroHistorySnapshot {
    gdpGrowthRate: number;
    inflationRate: number;
    unemploymentRate: number;
    interestRate: number;
    marketSentiment: number;
    bitcoinAdoption: number;
    fiatConfidence: number;
    btcDeflationRate: number;
    assetPrices: {
        stockIndex: number;
        bondIndex: number;
        gold: number;
        bitcoin: number;
        realEstate: number;
    };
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
    monetaryStandard: MonetaryStandard;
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
    regulatoryEnvironment: Record<Industry, number>;

    // Industry modifiers (from events)
    industryTAMModifiers?: Record<Industry, number>;

    // Events
    activeEvents: ActiveEvent[];
    pendingCascades: PendingCascade[];

    // Game progress
    yearsElapsed: number;
    singularityReached: boolean;

    // Tracking for periodic updates
    lastGdpUpdate?: Date;      // Quarterly (every 3 months)
    lastInflationUpdate?: Date; // Monthly
    lastUnemploymentUpdate?: Date; // Quarterly (every 3 months)
    lastInterestRateUpdate?: Date; // Every 6 weeks (Fed meetings)
    lastBitcoinAdoptionUpdate?: Date; // Slow, continuous but tracked
}
