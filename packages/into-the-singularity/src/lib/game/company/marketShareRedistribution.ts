/**
 * Market share redistribution by industry.
 * Active companies compete with a synthetic "rest of market"; shares are floored and capped.
 */

import type { Company, MacroState, Industry } from '$lib/game/types';
import {
    MARKET_SHARE_FLOOR_PERCENT,
    MARKET_SHARE_BASE_CAP_PERCENT,
    MARKET_SHARE_CAP_REDUCTION_BY_REGULATION,
    MARKET_SHARE_SMOOTHING_ALPHA,
    REST_OF_MARKET_COMPETITIVENESS
} from '$lib/game/constants/gameConstants';

export type ComputeCompetitivenessScore = (company: Company, macro?: MacroState) => number;

/**
 * Redistribute market share by industry.
 * Mutates company.marketShare. Uses computeScore to get per-company competitiveness.
 */
export function redistributeMarketShareByIndustry(
    companies: Map<string, Company>,
    macro: MacroState | undefined,
    computeScore: ComputeCompetitivenessScore
): void {
    const byIndustry = new Map<Industry, Company[]>();
    for (const company of companies.values()) {
        if (company.status !== 'active') continue;
        const list = byIndustry.get(company.industry) ?? [];
        list.push(company);
        byIndustry.set(company.industry, list);
    }

    for (const [, list] of byIndustry) {
        if (list.length === 0) continue;

        const rawPlayerShares = list.map(c => c.marketShare);
        const sumPlayers = rawPlayerShares.reduce((a, b) => a + b, 0);
        const playerShares =
            sumPlayers > 100 ? rawPlayerShares.map(s => (s / sumPlayers) * 100) : rawPlayerShares;
        const restShare = 100 - playerShares.reduce((a, b) => a + b, 0);

        const scores = list.map(c => computeScore(c, macro));
        const totalScore = REST_OF_MARKET_COMPETITIVENESS + scores.reduce((a, b) => a + b, 0);
        if (totalScore <= 0) continue;

        const targetRest = (100 * REST_OF_MARKET_COMPETITIVENESS) / totalScore;
        const targetPlayer = list.map((_, i) => (100 * scores[i]) / totalScore);

        const smoothedRest = (1 - MARKET_SHARE_SMOOTHING_ALPHA) * restShare + MARKET_SHARE_SMOOTHING_ALPHA * targetRest;
        const smoothedPlayer = list.map(
            (_, i) =>
                (1 - MARKET_SHARE_SMOOTHING_ALPHA) * playerShares[i] + MARKET_SHARE_SMOOTHING_ALPHA * targetPlayer[i]
        );

        const regulation = macro?.regulatoryEnvironment?.[list[0].industry] ?? 0;
        const maxCap = MARKET_SHARE_BASE_CAP_PERCENT - regulation * MARKET_SHARE_CAP_REDUCTION_BY_REGULATION;

        const floored = smoothedPlayer.map(s => Math.max(MARKET_SHARE_FLOOR_PERCENT, s));
        const capped = floored.map(s => Math.min(maxCap, s));
        const totalCapped = capped.reduce((a, b) => a + b, 0);
        if (totalCapped <= 0) continue;

        const targetTotalPlayer = 100 - smoothedRest;
        const scale = targetTotalPlayer / totalCapped;
        list.forEach((c, i) => {
            c.marketShare = capped[i] * scale;
        });
    }
}
