import { earliestFullMigrationEpoch } from './difficulty';
import { bestSchemeForArchetype, migrationCostBytes, scoreFit } from './fit';
import { COOP_SCHEMES, type CoopState, type RunScore, type RunScoreTier } from './types';

const TIER_LABELS: Record<RunScoreTier, string> = {
    textbook: 'Textbook migration',
    strong: 'Strong migration',
    solid: 'Solid enough',
    barely: 'Barely safe',
    scraped: 'Scraped through'
};

function clamp100(n: number): number {
    return Math.max(0, Math.min(100, n));
}

export function tierFor(total: number, fit: number, speed: number, byteEff: number, exposurePenalty = 0): RunScoreTier {
    if (exposurePenalty === 0 && total >= 90 && fit >= 80 && speed >= 80 && byteEff >= 80) return 'textbook';
    if (total >= 80) return 'strong';
    if (total >= 65) return 'solid';
    if (total >= 50) return 'barely';
    return 'scraped';
}

/** Score penalty (0..100) proportional to starting portfolio value lost to quantum exposure. */
export function computeExposurePenalty(state: CoopState): number {
    const exposureLost = state.wallets.reduce((sum, w) => sum + (w.valueLostToExposure ?? 0), 0);
    if (exposureLost <= 0) return 0;
    const startingTotal = state.wallets.reduce((sum, w) => sum + w.value + (w.valueLostToExposure ?? 0), 0);
    if (startingTotal <= 0) return 0;
    return clamp100(Math.round((exposureLost / startingTotal) * 100));
}

/** Speed relative to the earliest epoch the difficulty's migration cap allows. */
export function computeSpeedScore(state: CoopState): number {
    const earliest = earliestFullMigrationEpoch(state.wallets.length, state.migrationsPerEpoch);
    const span = Math.max(1, state.maxEpochs - earliest);
    return Math.round(clamp100(100 * ((state.maxEpochs - state.epoch) / span)));
}

export function computeRunScore(state: CoopState): RunScore {
    const wallets = state.wallets;
    const fitSum = wallets.reduce((sum, w) => {
        if (!w.migrated) return sum;
        return sum + scoreFit(w.archetype, w.scheme).total;
    }, 0);
    const fit = wallets.length === 0 ? 0 : Math.round(fitSum / wallets.length);

    const speed = computeSpeedScore(state);

    const migrated = wallets.filter(w => w.migrated);
    const optimal = migrated.reduce(
        (sum, w) => sum + migrationCostBytes(bestSchemeForArchetype(w.archetype, COOP_SCHEMES)),
        0
    );
    const actual = state.totalBytesSpent > 0 ? state.totalBytesSpent : 1;
    // Late wins: totalBytesSpent already only counts migrated spends; optimal uses migrated set.
    const byteEff = migrated.length === 0 ? 0 : clamp100(Math.round((100 * optimal) / Math.max(actual, 1)));

    const exposurePenalty = computeExposurePenalty(state);
    const total = clamp100(Math.round(0.5 * fit + 0.25 * speed + 0.25 * byteEff) - exposurePenalty);
    const tier = tierFor(total, fit, speed, byteEff, exposurePenalty);
    return { total, fit, speed, byteEff, exposurePenalty, tier, label: TIER_LABELS[tier] };
}

export function contextualRecapTips(score: RunScore): string[] {
    const tips: string[] = [];
    if (score.fit < 70) {
        tips.push('Fit was soft — match schemes to wallet archetypes (see fit breakdown) next time.');
    }
    if (score.speed < 70) {
        tips.push('Finishing all migrations earlier ends the run sooner and raises the speed part of your score.');
    }
    if (score.byteEff < 70) {
        tips.push('Byte budget was heavy — prefer smaller signatures when they still fit the archetype.');
    }
    return tips;
}
