import type { AiCompanyPreset, AiStance } from '#lib/game/types.js';
import {
    TREASURY_DEFAULT_ALT_ASSET_FRACTION_MULTIPLIER,
    TREASURY_DEFAULT_BITCOIN_FRACTION_MULTIPLIER,
    TREASURY_DEFAULT_INVESTMENT_CAP_MULTIPLIER
} from '#lib/game/constants/bitcoinTreasuryConstants.js';

export type InvestmentProfile = 'easy' | 'medium' | 'hard';

export interface AiCompanyBehaviorProfile {
    impliedStance: AiStance;
    rdPercentDelta: number;
    marketingPercentDelta: number;
    engineeringPercentDelta: number;
    manufacturingPercentDelta: number;
    aiPayrollPercentDelta: number;
    bitcoinFractionMultiplier: number;
    altAssetFractionMultiplier: number;
    investmentCapMultiplier: number;
    forceHardBitcoinRules?: boolean;
    investmentProfileOverride?: InvestmentProfile;
    /** Corporate Bitcoin treasury archetype (Strategy-style); drives budgets, financing bias, and BTC sell policy. */
    bitcoinTreasuryCompany?: boolean;
}

export const AI_COMPANY_PRESET_PROFILES: Record<AiCompanyPreset, AiCompanyBehaviorProfile> = {
    meta: {
        impliedStance: 'rd_racer',
        rdPercentDelta: 10,
        marketingPercentDelta: 8,
        engineeringPercentDelta: 5,
        manufacturingPercentDelta: -4,
        aiPayrollPercentDelta: 6,
        bitcoinFractionMultiplier: 0.6,
        altAssetFractionMultiplier: 1.1,
        investmentCapMultiplier: 1.05
    },
    google: {
        impliedStance: 'diversified',
        rdPercentDelta: 8,
        marketingPercentDelta: 3,
        engineeringPercentDelta: 4,
        manufacturingPercentDelta: -2,
        aiPayrollPercentDelta: 4,
        bitcoinFractionMultiplier: 0.8,
        altAssetFractionMultiplier: 1.1,
        investmentCapMultiplier: 1.05
    },
    amazon: {
        impliedStance: 'diversified',
        rdPercentDelta: -4,
        marketingPercentDelta: -2,
        engineeringPercentDelta: 8,
        manufacturingPercentDelta: 14,
        aiPayrollPercentDelta: 3,
        bitcoinFractionMultiplier: 0.4,
        altAssetFractionMultiplier: 1.0,
        investmentCapMultiplier: 1.15
    },
    strategy: {
        impliedStance: 'maximalist',
        rdPercentDelta: -10,
        marketingPercentDelta: -6,
        engineeringPercentDelta: -4,
        manufacturingPercentDelta: -8,
        aiPayrollPercentDelta: -2,
        bitcoinTreasuryCompany: true,
        bitcoinFractionMultiplier: TREASURY_DEFAULT_BITCOIN_FRACTION_MULTIPLIER,
        altAssetFractionMultiplier: TREASURY_DEFAULT_ALT_ASSET_FRACTION_MULTIPLIER,
        investmentCapMultiplier: TREASURY_DEFAULT_INVESTMENT_CAP_MULTIPLIER,
        forceHardBitcoinRules: true,
        investmentProfileOverride: 'hard'
    },
    nvidia: {
        impliedStance: 'rd_racer',
        rdPercentDelta: 11,
        marketingPercentDelta: 1,
        engineeringPercentDelta: 10,
        manufacturingPercentDelta: 12,
        aiPayrollPercentDelta: 7,
        bitcoinFractionMultiplier: 0.7,
        altAssetFractionMultiplier: 0.9,
        investmentCapMultiplier: 1.18
    },
    tesla: {
        impliedStance: 'rd_racer',
        rdPercentDelta: 7,
        marketingPercentDelta: 0,
        engineeringPercentDelta: 8,
        manufacturingPercentDelta: 10,
        aiPayrollPercentDelta: 2,
        bitcoinFractionMultiplier: 0.9,
        altAssetFractionMultiplier: 0.8,
        investmentCapMultiplier: 1.12
    }
};
