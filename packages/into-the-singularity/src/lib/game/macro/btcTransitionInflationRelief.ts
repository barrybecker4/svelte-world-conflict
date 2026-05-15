import type { MacroState } from '../types';
import {
    BTC_TRANSITION_HYBRID_DUAL_ANCHOR_ID,
    BTC_TRANSITION_STRATEGIC_COMMITMENT_ID
} from './bitcoinTransitionPath';

export type BtcTransitionInflationReliefTier = 'none' | 'gradual' | 'hybrid';

export const BTC_TRANSITION_INFLATION_SPIKE_CASCADE_MULTIPLIER: Record<
    Exclude<BtcTransitionInflationReliefTier, 'none'>,
    number
> = {
    gradual: 0.55,
    hybrid: 0.35
};

export const BTC_TRANSITION_HYPERINFLATION_ROLL_MULTIPLIER: Record<
    Exclude<BtcTransitionInflationReliefTier, 'none'>,
    number
> = {
    gradual: 0.6,
    hybrid: 0.4
};

const TRANSITIONAL_CONFIDENCE_RUNAWAY_SCALE: Record<BtcTransitionInflationReliefTier, number> = {
    none: 1,
    gradual: 0.85,
    hybrid: 0.68
};

const TRANSITIONAL_PI_TARGET_CAP: Record<BtcTransitionInflationReliefTier, number> = {
    none: 0.22,
    gradual: 0.21,
    hybrid: 0.19
};

const TRANSITIONAL_INFLATION_RATE_ABSOLUTE_MAX: Record<BtcTransitionInflationReliefTier, number> = {
    none: 0.26,
    gradual: 0.25,
    hybrid: 0.23
};

const TRANSITIONAL_BITCOIN_ADOPTION_RELIEF_MAX: Record<BtcTransitionInflationReliefTier, number> = {
    none: 0.05,
    gradual: 0.06,
    hybrid: 0.07
};

const CUMULATIVE_INFLATION_DAMPENER: Record<BtcTransitionInflationReliefTier, number> = {
    none: 1,
    gradual: 0.93,
    hybrid: 0.87
};

export function getBtcTransitionInflationReliefTier(macro: MacroState): BtcTransitionInflationReliefTier {
    if (macro.monetaryStandard !== 'transitional') return 'none';
    const occurred = macro.occurredEventIds ?? [];
    if (occurred.includes(BTC_TRANSITION_HYBRID_DUAL_ANCHOR_ID) || macro.btcGradualRegime === 'hybrid_permanent') {
        return 'hybrid';
    }
    if (occurred.includes(BTC_TRANSITION_STRATEGIC_COMMITMENT_ID) || macro.btcGradualRegime === 'scheduled_full') {
        return 'gradual';
    }
    return 'none';
}

export function transitionalConfidenceRunawayScale(tier: BtcTransitionInflationReliefTier): number {
    return TRANSITIONAL_CONFIDENCE_RUNAWAY_SCALE[tier];
}

export function transitionalPiTargetCap(tier: BtcTransitionInflationReliefTier): number {
    return TRANSITIONAL_PI_TARGET_CAP[tier];
}

export function transitionalInflationRateAbsoluteMax(tier: BtcTransitionInflationReliefTier): number {
    return TRANSITIONAL_INFLATION_RATE_ABSOLUTE_MAX[tier];
}

export function transitionalBitcoinAdoptionReliefMax(tier: BtcTransitionInflationReliefTier): number {
    return TRANSITIONAL_BITCOIN_ADOPTION_RELIEF_MAX[tier];
}

export function cumulativeInflationDampener(tier: BtcTransitionInflationReliefTier): number {
    return CUMULATIVE_INFLATION_DAMPENER[tier];
}

export function inflationSpikeCascadeMultiplier(tier: BtcTransitionInflationReliefTier): number {
    if (tier === 'none') return 1;
    return BTC_TRANSITION_INFLATION_SPIKE_CASCADE_MULTIPLIER[tier];
}
