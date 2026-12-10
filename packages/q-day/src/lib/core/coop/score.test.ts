import { describe, expect, it } from 'vitest';
import { createCoopState } from './createGame';
import { computeRunScore, contextualRecapTips, tierFor } from './score';
import { bestSchemeForArchetype, migrationCostBytes } from './fit';
import { COOP_SCHEMES } from './types';
import type { CoopState, Wallet } from './types';

function allMigratedOptimal(state: CoopState): CoopState {
    let spent = 0;
    const wallets = state.wallets.map((w: Wallet) => {
        const scheme = bestSchemeForArchetype(w.archetype, COOP_SCHEMES);
        spent += migrationCostBytes(scheme);
        return { ...w, scheme, migrated: true, chosenScheme: scheme };
    });
    return { ...state, wallets, totalBytesSpent: spent, runScore: null };
}

describe('computeRunScore', () => {
    it('gives high speed and byteEff 100 on epoch-0 optimal full migration', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const state = allMigratedOptimal(base);
        const score = computeRunScore(state);
        expect(score.speed).toBe(100);
        expect(score.byteEff).toBe(100);
        expect(score.fit).toBeGreaterThan(70);
        expect(score.total).toBe(Math.round(0.5 * score.fit + 0.25 * score.speed + 0.25 * score.byteEff));
    });

    it('speed is 0 at last epoch', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const state = { ...allMigratedOptimal(base), epoch: 8 };
        expect(computeRunScore(state).speed).toBe(0);
    });

    it('dilutes fit when some wallets unmigrated', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const full = allMigratedOptimal(base);
        const partial = {
            ...full,
            wallets: full.wallets.map((w, i) => (i === 0 ? { ...w, migrated: false, scheme: 'schnorr' as const } : w)),
            totalBytesSpent: full.wallets.slice(1).reduce((s, w) => s + migrationCostBytes(w.scheme), 0)
        };
        const fullFit = computeRunScore(full).fit;
        const partialFit = computeRunScore(partial).fit;
        expect(partialFit).toBeLessThan(fullFit);
    });

    it('byteEff drops when overspending vs optimal', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const optimal = allMigratedOptimal(base);
        const bloated = {
            ...optimal,
            wallets: optimal.wallets.map(w => ({
                ...w,
                scheme: 'slh-dsa' as const,
                migrated: true,
                chosenScheme: 'slh-dsa' as const
            })),
            totalBytesSpent: optimal.wallets.length * migrationCostBytes('slh-dsa')
        };
        expect(computeRunScore(bloated).byteEff).toBeLessThan(100);
    });

    it('Textbook requires total >= 90, each part >= 80, and zero exposure penalty', () => {
        expect(tierFor(96, 100, 100, 79)).not.toBe('textbook');
        expect(tierFor(90, 80, 80, 80)).toBe('textbook');
        expect(tierFor(89, 100, 100, 100)).not.toBe('textbook');
        expect(tierFor(95, 90, 100, 100, 5)).not.toBe('textbook');
    });

    it('deducts quantum exposure losses from total score and prevents textbook tier', () => {
        const base = createCoopState({
            seed: 42,
            difficulty: 'hard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        const optimal = allMigratedOptimal(base);
        const cleanScore = computeRunScore(optimal);
        expect(cleanScore.exposurePenalty).toBe(0);

        const withExposure: CoopState = {
            ...optimal,
            wallets: optimal.wallets.map((w, i) =>
                i === 0
                    ? {
                          ...w,
                          value: Math.max(0, w.value - 20),
                          valueLostToExposure: 20
                      }
                    : w
            )
        };
        const hitScore = computeRunScore(withExposure);
        expect(hitScore.exposurePenalty).toBeGreaterThan(0);
        expect(hitScore.total).toBe(cleanScore.total - (hitScore.exposurePenalty ?? 0));
        expect(hitScore.tier).not.toBe('textbook');
    });
});

describe('contextualRecapTips', () => {
    it('returns no tips when all parts are strong', () => {
        expect(
            contextualRecapTips({
                total: 90,
                fit: 90,
                speed: 90,
                byteEff: 90,
                tier: 'strong',
                label: 'Strong migration'
            })
        ).toEqual([]);
    });

    it('returns fit tip when fit < 70', () => {
        const tips = contextualRecapTips({
            total: 60,
            fit: 50,
            speed: 90,
            byteEff: 90,
            tier: 'barely',
            label: 'Barely safe'
        });
        expect(tips.some(t => /fit|scheme|archetype/i.test(t))).toBe(true);
    });

    it('returns speed tip when speed < 70', () => {
        const tips = contextualRecapTips({
            total: 60,
            fit: 90,
            speed: 50,
            byteEff: 90,
            tier: 'barely',
            label: 'Barely safe'
        });
        expect(tips.some(t => /speed|earlier|sooner/i.test(t))).toBe(true);
    });

    it('returns byteEff tip when byteEff < 70', () => {
        const tips = contextualRecapTips({
            total: 60,
            fit: 90,
            speed: 90,
            byteEff: 50,
            tier: 'barely',
            label: 'Barely safe'
        });
        expect(tips.some(t => /byte|signature|budget/i.test(t))).toBe(true);
    });
});
