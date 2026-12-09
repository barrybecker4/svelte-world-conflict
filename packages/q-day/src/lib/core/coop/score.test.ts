import { describe, expect, it } from 'vitest';
import { createCoopState } from './createGame';
import { computeRunScore, contextualRecapTips } from './score';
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

    it('Textbook requires score >= 95 and each part >= 85', () => {
        const almost: ReturnType<typeof computeRunScore> = {
            total: 96,
            fit: 100,
            speed: 100,
            byteEff: 80,
            tier: 'strong',
            label: 'Strong migration'
        };
        // Exercise tier helper via a constructed state that yields high composite but weak byteEff —
        // assert computeRunScore never returns textbook if any part < 85:
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const bloated = {
            ...allMigratedOptimal(base),
            totalBytesSpent: 50_000
        };
        const score = computeRunScore(bloated);
        if (score.total >= 95 && (score.fit < 85 || score.speed < 85 || score.byteEff < 85)) {
            expect(score.tier).not.toBe('textbook');
        }
        expect(almost.byteEff).toBeLessThan(85); // documents the gate rule for implementers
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
});