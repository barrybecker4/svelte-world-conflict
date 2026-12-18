import { describe, expect, it } from 'vitest';
import { createCoopState } from './createGame';
import { reduce } from './reducer';
import { canStageWallet, isStagedWallet, migrationsRemaining, stagedCount, unreservedMigrationSlots } from './staging';

describe('staging slot reservation', () => {
    it('lets the planner release an unaffordable plan and spend the slot elsewhere', () => {
        let state = createCoopState({
            seed: 42,
            difficulty: 'hard',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        const plan = { type: 'chooseScheme', seatIndex: 0, walletId: 'w0' } as const;
        state = reduce(state, { ...plan, scheme: 'slh-dsa' });
        expect(unreservedMigrationSlots(state)).toBe(0);
        expect(reduce(state, { ...plan, scheme: null, seatIndex: 1 })).toEqual(state);
        state = reduce(state, { ...plan, scheme: null });
        expect(state.wallets[0]).toMatchObject({ chosenScheme: null, stagedBy: null });
        expect(state.lastFitBreakdown).toBeNull();
        expect(state.totalBytesSpent).toBe(0);
        expect(canStageWallet(state, 'w1')).toBe(true);
    });

    it('counts planned PQ wallets and unreserved slots on Standard (1/epoch)', () => {
        let state = createCoopState({
            seed: 21,
            difficulty: 'standard',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        expect(state.migrationsPerEpoch).toBe(1);
        expect(migrationsRemaining(state)).toBe(1);
        expect(stagedCount(state)).toBe(0);
        expect(unreservedMigrationSlots(state)).toBe(1);

        const cold = state.wallets.find(wallet => wallet.archetype === 'cold-vault')!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: cold.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        expect(isStagedWallet(state.wallets.find(wallet => wallet.id === cold.id)!)).toBe(true);
        expect(stagedCount(state)).toBe(1);
        expect(unreservedMigrationSlots(state)).toBe(0);
        expect(canStageWallet(state, cold.id)).toBe(true);
    });

    it('blocks staging beyond the epoch migration cap so teammates cannot steal reserved slots', () => {
        let state = createCoopState({
            seed: 22,
            difficulty: 'standard',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        // Exercise multi-slot reservation with an artificial 2-slot cap (Standard is now 1/epoch).
        state = { ...state, migrationsPerEpoch: 2, blockBytesRemaining: 20_000 };
        const [a, b, c] = state.wallets;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: a!.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: b!.id,
            scheme: 'ml-dsa',
            seatIndex: 1
        });
        expect(stagedCount(state)).toBe(2);
        expect(unreservedMigrationSlots(state)).toBe(0);
        expect(canStageWallet(state, c!.id)).toBe(false);

        const beforeScheme = state.wallets.find(wallet => wallet.id === c!.id)!.chosenScheme;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: c!.id,
            scheme: 'shrincs',
            seatIndex: 1
        });
        expect(state.wallets.find(wallet => wallet.id === c!.id)!.chosenScheme).toBe(beforeScheme);
        expect(state.log.some(entry => /Cannot plan/i.test(entry.detail))).toBe(true);

        // Bob migrates his own reserved plan — Alice's reservation remains.
        state = reduce(state, { type: 'migrate', walletId: b!.id, seatIndex: 1 });
        expect(state.wallets.find(wallet => wallet.id === b!.id)!.migrated).toBe(true);
        expect(state.migrationActorsThisEpoch).toEqual(['Bob']);
        expect(stagedCount(state)).toBe(1);
        expect(migrationsRemaining(state)).toBe(1);
        expect(state.wallets.find(wallet => wallet.id === a!.id)!.chosenScheme).toBe('falcon');
    });

    it('logs when a migrate is attempted with no slots left', () => {
        let state = createCoopState({
            seed: 23,
            difficulty: 'hard',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        expect(state.migrationsPerEpoch).toBe(1);
        const first = state.wallets[0]!;
        const second = state.wallets[1]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: first.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: first.id, seatIndex: 0 });
        expect(migrationsRemaining(state)).toBe(0);

        // Force a staged wallet without going through canStage (simulate race / stale client).
        state = {
            ...state,
            wallets: state.wallets.map(wallet =>
                wallet.id === second.id ? { ...wallet, chosenScheme: 'ml-dsa' as const, stagedBy: 'Alice' } : wallet
            )
        };
        state = reduce(state, { type: 'migrate', walletId: second.id, seatIndex: 0 });
        expect(state.wallets.find(wallet => wallet.id === second.id)!.migrated).toBe(false);
        expect(state.log.some(entry => /dropped — no migrations left/i.test(entry.detail))).toBe(true);
    });

    it('credits both migrator and original stager when a teammate carries out a plan', () => {
        let state = createCoopState({
            seed: 24,
            difficulty: 'standard',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        state = { ...state, blockBytesRemaining: 20_000 };
        const lightning = state.wallets.find(wallet => wallet.archetype === 'lightning')!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: lightning.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: lightning.id, seatIndex: 1 });
        const last = state.log[state.log.length - 1]!;
        expect(last.detail).toContain('Bob migrated');
        expect(last.detail).toMatch(/plan staged by Alice/);
        expect(state.migrationActorsThisEpoch).toEqual(['Bob']);
    });

    it('logs when overwriting a teammate staged plan', () => {
        let state = createCoopState({
            seed: 25,
            difficulty: 'easy',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        const cold = state.wallets.find(wallet => wallet.archetype === 'cold-vault')!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: cold.id,
            scheme: 'slh-dsa',
            seatIndex: 0
        });
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: cold.id,
            scheme: 'shrincs',
            seatIndex: 1
        });
        expect(state.wallets.find(wallet => wallet.id === cold.id)!.stagedBy).toBe('Bob');
        expect(state.log.some(entry => /replaced Alice's plan/i.test(entry.detail))).toBe(true);
    });

    it('locks a ready player’s plan until they return to planning', () => {
        const initial = createCoopState({
            seed: 42,
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        const plan = { type: 'chooseScheme', walletId: 'w0', seatIndex: 0, scheme: 'falcon' } as const;
        const migrate = { type: 'migrate', walletId: 'w0', seatIndex: 0 } as const;
        const ready = reduce(reduce(initial, plan), { type: 'markReady', seatIndex: 0 });
        expect(reduce(ready, { ...plan, scheme: null }).wallets[0]?.chosenScheme).toBe('falcon');
        expect(reduce(ready, migrate).totalBytesSpent).toBe(0);
        expect(reduce(ready, { type: 'relayBoost', seatIndex: 1 }).blockBytesRemaining).toBeGreaterThan(
            ready.blockBytesRemaining
        );
        const editing = reduce(ready, { type: 'unmarkReady', seatIndex: 0 });
        expect(reduce(editing, migrate).totalBytesSpent).toBeGreaterThan(0);
    });

    it('blocks Ready when a seat has more staged plans than remaining slots', () => {
        let state = createCoopState({
            seed: 26,
            difficulty: 'hard',
            seats: [{ slotIndex: 0, name: 'Alice', isAI: false }]
        });
        const [a, b] = state.wallets;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: a!.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        // Bypass reservation to simulate oversubscription after a teammate burned slots.
        state = {
            ...state,
            migrationsThisEpoch: 0,
            wallets: state.wallets.map(wallet =>
                wallet.id === b!.id ? { ...wallet, chosenScheme: 'ml-dsa' as const, stagedBy: 'Alice' } : wallet
            )
        };
        // Hard cap is 1; Alice now has 2 staged.
        expect(stagedCount(state)).toBe(2);
        expect(migrationsRemaining(state)).toBe(1);
        state = reduce(state, { type: 'markReady', seatIndex: 0 });
        expect(state.seats[0]!.ready).toBe(false);
        expect(state.log.some(entry => /cannot ready yet/i.test(entry.detail))).toBe(true);
    });
});
