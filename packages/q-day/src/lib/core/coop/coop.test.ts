import { describe, expect, it } from 'vitest';
import { createCoopState, createFourAiGame } from './createGame';
import { scoreFit, bestSchemeForArchetype } from './fit';
import { playFullAiGame, reduce } from './reducer';
import { COOP_SCHEMES } from './types';

describe('coop fit', () => {
    it('prefers PQ schemes over schnorr for cold vault', () => {
        const schnorr = scoreFit('cold-vault', 'schnorr').total;
        const slh = scoreFit('cold-vault', 'slh-dsa').total;
        expect(slh).toBeGreaterThan(schnorr);
        expect(bestSchemeForArchetype('cold-vault', COOP_SCHEMES)).toBe('slh-dsa');
    });

    it('always returns numeric Signature size for SLH-DSA on cold vault (#460)', () => {
        const parts = scoreFit('cold-vault', 'slh-dsa').parts;
        expect(typeof parts.signatureSize).toBe('number');
        expect(Number.isFinite(parts.signatureSize)).toBe(true);
        expect(parts.signatureSize).toBeGreaterThanOrEqual(0);
        expect(parts.signatureSize).toBeLessThanOrEqual(100);
    });
});

describe('coop reducer', () => {
    it('8-epoch 4-AI game always terminates', () => {
        for (let seed = 1; seed <= 12; seed++) {
            const final = playFullAiGame(createFourAiGame(seed));
            expect(['won', 'lost']).toContain(final.phase);
            expect(final.epoch).toBeGreaterThan(0);
            expect(final.epoch).toBeLessThanOrEqual(final.maxEpochs);
        }
    });

    it('same seed yields identical traces', () => {
        const a = playFullAiGame(createFourAiGame(42));
        const b = playFullAiGame(createFourAiGame(42));
        expect(a).toEqual(b);
    });

    it('chooseScheme + migrate spends block budget', () => {
        let state = createFourAiGame(7);
        const wallet = state.wallets[0]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'ml-dsa',
            seatIndex: 0
        });
        const before = state.blockBytesRemaining;
        state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        expect(state.wallets[0]!.migrated).toBe(true);
        expect(state.blockBytesRemaining).toBeLessThan(before);
    });

    it('research boosts damaged scheme health, logs an event, and ignores already-full schemes', () => {
        let state = createCoopState({
            seed: 7,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        state = {
            ...state,
            seats: state.seats.map(seat =>
                seat.slotIndex === 0 ? { ...seat, role: 'security-researcher' as const } : seat
            )
        };
        const beforePool = state.researchPool;
        // Already at 100 — should not waste a research point.
        state = reduce(state, { type: 'research', scheme: 'ml-dsa', seatIndex: 0 });
        expect(state.researchPool).toBe(beforePool);

        // Damaged scheme should be raised and logged.
        state = {
            ...state,
            schemeHealth: { ...state.schemeHealth, shrincs: 90 }
        };
        state = reduce(state, { type: 'research', scheme: 'shrincs', seatIndex: 0 });
        expect(state.researchPool).toBe(beforePool - 1);
        expect(state.schemeHealth.shrincs).toBe(100);
        expect(state.log.some(entry => entry.kind === 'researched' && /shrincs/i.test(entry.detail))).toBe(true);
    });

    it('attributes staged schemes and migrations to the acting player and computes exact wallet fit', () => {
        let state = createCoopState({
            seed: 12,
            difficulty: 'standard',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        // Two concurrent plans need a 2-slot epoch (Standard is 1/epoch after roles/coordination).
        state = { ...state, migrationsPerEpoch: 2, blockBytesRemaining: 20_000 };
        const cold = state.wallets.find(w => w.archetype === 'cold-vault')!;
        const lightning = state.wallets.find(w => w.archetype === 'lightning')!;

        state = reduce(state, { type: 'chooseScheme', walletId: cold.id, scheme: 'slh-dsa', seatIndex: 0 });
        expect(state.wallets.find(w => w.id === cold.id)!.stagedBy).toBe('Alice');

        // Bob stages a different wallet, overwriting lastFitBreakdown
        state = reduce(state, { type: 'chooseScheme', walletId: lightning.id, scheme: 'falcon', seatIndex: 1 });
        expect(state.wallets.find(w => w.id === lightning.id)!.stagedBy).toBe('Bob');

        // Alice migrates cold vault — log must report Alice and cold vault's exact slh-dsa fit, not lightning's!
        const expectedFit = scoreFit('cold-vault', 'slh-dsa').total;
        state = reduce(state, { type: 'migrate', walletId: cold.id, seatIndex: 0 });
        const migratedCold = state.wallets.find(w => w.id === cold.id)!;
        expect(migratedCold.migrated).toBe(true);
        expect(migratedCold.stagedBy).toBeNull();
        const lastLog = state.log[state.log.length - 1]!;
        expect(lastLog.detail).toContain('Alice');
        expect(lastLog.detail).toContain(`fit ${expectedFit}/100`);
    });

    it('supports unmarkReady so teammates can revise plans before epoch advances', () => {
        let state = createCoopState({
            seed: 15,
            difficulty: 'standard',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        state = reduce(state, { type: 'markReady', seatIndex: 0 });
        expect(state.seats[0]!.ready).toBe(true);
        state = reduce(state, { type: 'unmarkReady', seatIndex: 0 });
        expect(state.seats[0]!.ready).toBe(false);
    });
});

describe('early win and graded score', () => {
    it('wins immediately when all wallets migrated at epoch 0', () => {
        let state = createCoopState({
            seed: 3,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8,
            qDayThreshold: 8
        });
        // Best-scheme costs are about 16.5kB; one epoch only holds 12kB.
        state.blockBytesRemaining = 20_000;
        for (const wallet of state.wallets) {
            const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
            state = reduce(state, {
                type: 'chooseScheme',
                walletId: wallet.id,
                scheme,
                seatIndex: 0
            });
            state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        }
        expect(state.phase).toBe('won');
        expect(state.epoch).toBe(0);
        expect(state.runScore).not.toBeNull();
        expect(state.runScore!.speed).toBe(100);
        expect(state.totalBytesSpent).toBeGreaterThan(0);
    });

    it('loses at clock end with under 50% migrated value and null score', () => {
        let state = createCoopState({
            seed: 3,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 2,
            qDayThreshold: 2
        });
        // Migrate nothing; advance until terminal
        for (let i = 0; i < 4 && state.phase === 'planning'; i++) {
            state = reduce(state, { type: 'markReady', seatIndex: 0 });
            state = reduce(state, { type: 'advanceEpoch' });
        }
        expect(state.phase).toBe('lost');
        expect(state.runScore).toBeNull();
    });

    it('scores a clock-end win when at least half the value is migrated', () => {
        let state = createCoopState({
            seed: 3,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 2,
            qDayThreshold: 2
        });
        for (const wallet of state.wallets) wallet.value = 10;
        state.wallets[0]!.value = 50;
        const wallet = state.wallets[0]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        for (let i = 0; i < 4 && state.phase === 'planning'; i++) {
            state = reduce(state, { type: 'markReady', seatIndex: 0 });
            state = reduce(state, { type: 'advanceEpoch' });
        }
        expect(state.phase).toBe('won');
        expect(state.wallets.some(entry => !entry.migrated)).toBe(true);
        expect(state.runScore).not.toBeNull();
        expect(state.runScore!.label.length).toBeGreaterThan(0);
        expect(state.totalBytesSpent).toBeGreaterThan(0);
    });

    it('keeps an early win when the finishing migrations happen inside advanceEpoch', () => {
        let state = createFourAiGame(7);
        state = reduce(state, { type: 'runAiTurn' });
        state = reduce(state, { type: 'advanceEpoch' });
        const epochWhenRemainingFit = state.epoch;
        state = reduce(state, { type: 'advanceEpoch' });
        expect(state.phase).toBe('won');
        expect(state.epoch).toBe(epochWhenRemainingFit);
        expect(state.runScore).not.toBeNull();
        expect(state.totalBytesSpent).toBeGreaterThan(0);
    });
});
