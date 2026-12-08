import { collectAiActions } from './ai';
import { resolveEpoch } from './epoch';
import { migrationCostBytes, scoreFit } from './fit';
import type { CoopAction, CoopState } from './types';

function cloneState(state: CoopState): CoopState {
    return {
        ...state,
        wallets: state.wallets.map(wallet => ({ ...wallet })),
        seats: state.seats.map(seat => ({ ...seat })),
        schemeHealth: { ...state.schemeHealth },
        log: [...state.log],
        lastFitBreakdown: state.lastFitBreakdown ? { ...state.lastFitBreakdown } : null
    };
}

function allHumansReady(state: CoopState): boolean {
    const humans = state.seats.filter(seat => !seat.isAI);
    if (humans.length === 0) return state.seats.every(seat => seat.ready);
    return humans.every(seat => seat.ready);
}

function applyChooseScheme(state: CoopState, action: Extract<CoopAction, { type: 'chooseScheme' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    wallet.chosenScheme = action.scheme;
    const breakdown = scoreFit(wallet.archetype, action.scheme);
    breakdown.walletId = wallet.id;
    state.lastFitBreakdown = breakdown;
    state.sequence += 1;
    return state;
}

function applyMigrate(state: CoopState, action: Extract<CoopAction, { type: 'migrate' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    const scheme = wallet.chosenScheme;
    if (!scheme || scheme === 'schnorr') return state;
    const cost = migrationCostBytes(scheme);
    if (cost > state.blockBytesRemaining) return state;
    state.blockBytesRemaining -= cost;
    wallet.scheme = scheme;
    wallet.migrated = true;
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'migrated',
        detail: `${wallet.label} migrated to ${scheme} (fit ${state.lastFitBreakdown?.total ?? '?'}/100).`
    });
    return state;
}

function applyResearch(state: CoopState, action: Extract<CoopAction, { type: 'research' }>) {
    if (state.researchPool <= 0) return state;
    state.researchPool -= 1;
    state.schemeHealth[action.scheme] = Math.min(100, state.schemeHealth[action.scheme] + 8);
    state.sequence += 1;
    return state;
}

function applyMarkReady(state: CoopState, action: Extract<CoopAction, { type: 'markReady' }>) {
    const seat = state.seats.find(entry => entry.slotIndex === action.seatIndex);
    if (!seat) return state;
    seat.ready = true;
    state.sequence += 1;
    return state;
}

export function reduce(state: CoopState, action: CoopAction): CoopState {
    if (state.phase === 'won' || state.phase === 'lost') return state;

    let next = cloneState(state);

    if (action.type === 'chooseScheme') return applyChooseScheme(next, action);
    if (action.type === 'migrate') return applyMigrate(next, action);
    if (action.type === 'research') return applyResearch(next, action);
    if (action.type === 'markReady') {
        next = applyMarkReady(next, action);
        return next;
    }
    if (action.type === 'runAiTurn') {
        const aiActions = collectAiActions(next);
        for (const aiAction of aiActions) {
            next = reduce(next, aiAction);
        }
        return next;
    }
    if (action.type === 'advanceEpoch') {
        if (!allHumansReady(next) && next.seats.some(seat => !seat.isAI)) return state;
        // Ensure AI finished planning before epoch rolls.
        next = reduce(next, { type: 'runAiTurn' });
        if (!next.seats.every(seat => seat.ready)) {
            for (const seat of next.seats) {
                if (!seat.ready) seat.ready = true;
            }
        }
        return resolveEpoch(next);
    }
    return state;
}

/** Play until terminal using only AI + advanceEpoch (for sims). */
export function playFullAiGame(initial: CoopState): CoopState {
    let state = initial;
    let guard = 0;
    while (state.phase !== 'won' && state.phase !== 'lost' && guard < 40) {
        state = reduce(state, { type: 'runAiTurn' });
        state = reduce(state, { type: 'advanceEpoch' });
        guard += 1;
    }
    return state;
}
