import { describe, expect, it } from 'vitest';
import { createCoopState } from './createGame';
import { migrationCostBytes } from './fit';
import { reduce } from './reducer';
import { HARDWARE_COST_FACTOR, migrationCostForRole, NODE_RELAY_BOOST_BYTES, RESEARCH_HEAL } from './roles';

function withRole(
    state: ReturnType<typeof createCoopState>,
    seatIndex: number,
    role: 'hardware-lead' | 'node-operator' | 'security-researcher' | 'wallet-owner'
) {
    return {
        ...state,
        seats: state.seats.map(seat =>
            seat.slotIndex === seatIndex ? { ...seat, role, abilityUsedThisEpoch: false } : seat
        )
    };
}

describe('role abilities', () => {
    it('only the Security Researcher can spend research pool', () => {
        let state = createCoopState({
            seed: 3,
            seats: [
                { slotIndex: 0, name: 'Ops', isAI: false },
                { slotIndex: 1, name: 'Sci', isAI: false }
            ]
        });
        state = withRole(state, 0, 'node-operator');
        state = withRole(state, 1, 'security-researcher');
        state = {
            ...state,
            schemeHealth: { ...state.schemeHealth, falcon: 80 }
        };

        const blocked = reduce(state, { type: 'research', scheme: 'falcon', seatIndex: 0 });
        expect(blocked.researchPool).toBe(state.researchPool);
        expect(blocked.schemeHealth.falcon).toBe(80);

        const healed = reduce(state, { type: 'research', scheme: 'falcon', seatIndex: 1 });
        expect(healed.researchPool).toBe(state.researchPool - 1);
        expect(healed.schemeHealth.falcon).toBe(Math.min(100, 80 + RESEARCH_HEAL));
    });

    it('Hardware Lead gets a discount on cold-vault migrations', () => {
        let state = createCoopState({
            seed: 4,
            difficulty: 'easy',
            seats: [{ slotIndex: 0, name: 'Lead', isAI: false }]
        });
        state = withRole(state, 0, 'hardware-lead');
        const cold = state.wallets.find(wallet => wallet.archetype === 'cold-vault')!;
        const base = migrationCostBytes('falcon');
        const discounted = migrationCostForRole('falcon', 100, null, 'hardware-lead', 'cold-vault');
        expect(discounted).toBe(Math.round(base * HARDWARE_COST_FACTOR));

        state = reduce(state, {
            type: 'chooseScheme',
            walletId: cold.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        const before = state.blockBytesRemaining;
        state = reduce(state, { type: 'migrate', walletId: cold.id, seatIndex: 0 });
        expect(state.wallets.find(wallet => wallet.id === cold.id)!.migrated).toBe(true);
        expect(before - state.blockBytesRemaining).toBe(discounted);
    });

    it('Node Operator can relay-boost once per epoch', () => {
        let state = createCoopState({
            seed: 5,
            seats: [{ slotIndex: 0, name: 'Node', isAI: false }]
        });
        state = withRole(state, 0, 'node-operator');
        const before = state.blockBytesRemaining;
        state = reduce(state, { type: 'relayBoost', seatIndex: 0 });
        expect(state.blockBytesRemaining).toBe(before + NODE_RELAY_BOOST_BYTES);
        expect(state.seats[0]!.abilityUsedThisEpoch).toBe(true);

        const again = reduce(state, { type: 'relayBoost', seatIndex: 0 });
        expect(again.blockBytesRemaining).toBe(state.blockBytesRemaining);
        expect(again.sequence).toBe(state.sequence);
    });

    it('Wallet Owner can shield a wallet from the next Shor pass', () => {
        let state = createCoopState({
            seed: 6,
            seats: [{ slotIndex: 0, name: 'Owner', isAI: false }]
        });
        state = withRole(state, 0, 'wallet-owner');
        const wallet = state.wallets[0]!;
        state = {
            ...state,
            quantumLevel: wallet.exposure,
            wallets: state.wallets.map(entry =>
                entry.id === wallet.id ? { ...entry, value: 40, valueLostToExposure: 0 } : entry
            )
        };
        state = reduce(state, { type: 'shieldWallet', walletId: wallet.id, seatIndex: 0 });
        expect(state.wallets.find(entry => entry.id === wallet.id)!.shielded).toBe(true);

        state = reduce(state, { type: 'markReady', seatIndex: 0 });
        state = reduce(state, { type: 'advanceEpoch' });
        const after = state.wallets.find(entry => entry.id === wallet.id)!;
        expect(after.value).toBe(40);
        expect(after.valueLostToExposure).toBe(0);
        expect(after.shielded).toBe(false);
        expect(state.log.some(entry => entry.kind === 'shielded' && /held/.test(entry.detail))).toBe(true);
    });
});

describe('claims and pings', () => {
    it('blocks migrate when another seat claimed the wallet', () => {
        let state = createCoopState({
            seed: 8,
            difficulty: 'easy',
            seats: [
                { slotIndex: 0, name: 'Alice', isAI: false },
                { slotIndex: 1, name: 'Bob', isAI: false }
            ]
        });
        const wallet = state.wallets[0]!;
        state = reduce(state, { type: 'claimWallet', walletId: wallet.id, seatIndex: 0 });
        expect(state.wallets[0]!.claimedBySeat).toBe(0);

        state = reduce(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'falcon',
            seatIndex: 1
        });
        const blocked = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 1 });
        expect(blocked.wallets[0]!.migrated).toBe(false);

        state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        expect(state.wallets[0]!.migrated).toBe(true);
        expect(state.wallets[0]!.claimedBySeat).toBeNull();
    });

    it('records preset pings in the ring buffer and event log', () => {
        let state = createCoopState({
            seed: 9,
            seats: [{ slotIndex: 0, name: 'Alice', isAI: false }]
        });
        const wallet = state.wallets[1]!;
        state = reduce(state, {
            type: 'ping',
            seatIndex: 0,
            kind: 'propose-scheme',
            walletId: wallet.id,
            scheme: 'ml-dsa'
        });
        expect(state.pings).toHaveLength(1);
        expect(state.pings[0]!.kind).toBe('propose-scheme');
        expect(state.pings[0]!.detail).toMatch(/Alice proposes ML-DSA/);
        expect(state.log.some(entry => entry.kind === 'ping')).toBe(true);
    });

    it('clears claims when the epoch advances', () => {
        let state = createCoopState({
            seed: 10,
            seats: [{ slotIndex: 0, name: 'Alice', isAI: false }]
        });
        const wallet = state.wallets[2]!;
        state = reduce(state, { type: 'claimWallet', walletId: wallet.id, seatIndex: 0 });
        state = reduce(state, { type: 'markReady', seatIndex: 0 });
        state = reduce(state, { type: 'advanceEpoch' });
        expect(state.wallets.find(entry => entry.id === wallet.id)!.claimedBySeat).toBeNull();
        expect(state.seats[0]!.abilityUsedThisEpoch).toBe(false);
    });
});
