import { bestSchemeForArchetype, effectiveMigrationCostBytes } from './fit';
import type { CoopAction, CoopState } from './types';
import { COOP_SCHEMES } from './types';

function planMigrations(
    state: CoopState,
    seatIndex: number,
    budget: number,
    migrationsLeft: number,
    alreadyQueued: Set<string>
): { actions: CoopAction[]; budget: number; migrationsUsed: number } {
    const actions: CoopAction[] = [];
    let remainingBudget = budget;
    let remainingMigrations = migrationsLeft;
    let migrationsUsed = 0;

    for (const wallet of state.wallets) {
        if (wallet.migrated) continue;
        if (alreadyQueued.has(wallet.id)) continue;
        if (remainingMigrations <= 0) break;
        const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
        const cost = effectiveMigrationCostBytes(
            scheme,
            state.schemeHealth[scheme] ?? 100,
            state.healthCostThreshold
        );
        if (cost > remainingBudget) continue;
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
        alreadyQueued.add(wallet.id);
        remainingBudget -= cost;
        remainingMigrations -= 1;
        migrationsUsed += 1;
    }

    actions.push({ type: 'markReady', seatIndex });
    return { actions, budget: remainingBudget, migrationsUsed };
}

/** Deterministic AI: pick best PQ scheme per unmigrated wallet and migrate if budget/cap allows. */
export function chooseSchemeByFit(state: CoopState, seatIndex: number): CoopAction[] {
    const seat = state.seats.find(entry => entry.slotIndex === seatIndex);
    if (!seat) return [];

    const migrationsLeft =
        state.migrationsPerEpoch === null
            ? Number.POSITIVE_INFINITY
            : Math.max(0, state.migrationsPerEpoch - state.migrationsThisEpoch);

    return planMigrations(
        state,
        seatIndex,
        state.blockBytesRemaining,
        migrationsLeft,
        new Set()
    ).actions;
}

export function collectAiActions(state: CoopState): CoopAction[] {
    const actions: CoopAction[] = [];
    let budget = state.blockBytesRemaining;
    let migrationsUsed = state.migrationsThisEpoch;
    const queued = new Set<string>();

    for (const seat of state.seats) {
        if (!seat.isAI) continue;
        if (seat.ready) continue;

        const migrationsLeft =
            state.migrationsPerEpoch === null
                ? Number.POSITIVE_INFINITY
                : Math.max(0, (state.migrationsPerEpoch ?? 0) - migrationsUsed);

        const planned = planMigrations(state, seat.slotIndex, budget, migrationsLeft, queued);
        actions.push(...planned.actions);
        budget = planned.budget;
        migrationsUsed += planned.migrationsUsed;
    }
    return actions;
}
