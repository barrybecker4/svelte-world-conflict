import { bestSchemeForArchetype, migrationCostBytes } from './fit';
import type { CoopAction, CoopState } from './types';
import { COOP_SCHEMES } from './types';

/** Deterministic AI: pick best PQ scheme per unmigrated wallet and migrate if budget allows. */
export function chooseSchemeByFit(state: CoopState, seatIndex: number): CoopAction[] {
    const seat = state.seats.find(entry => entry.slotIndex === seatIndex);
    if (!seat) return [];

    const actions: CoopAction[] = [];
    let budget = state.blockBytesRemaining;

    for (const wallet of state.wallets) {
        if (wallet.migrated) continue;
        const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
        const cost = migrationCostBytes(scheme);
        if (cost > budget) continue;
        actions.push({
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme,
            seatIndex
        });
        actions.push({
            type: 'migrate',
            walletId: wallet.id,
            seatIndex
        });
        budget -= cost;
    }

    actions.push({ type: 'markReady', seatIndex });
    return actions;
}

export function collectAiActions(state: CoopState): CoopAction[] {
    const actions: CoopAction[] = [];
    for (const seat of state.seats) {
        if (!seat.isAI) continue;
        if (seat.ready) continue;
        actions.push(...chooseSchemeByFit(state, seat.slotIndex));
    }
    return actions;
}
