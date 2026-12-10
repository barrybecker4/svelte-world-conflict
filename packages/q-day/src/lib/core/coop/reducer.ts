import { collectAiActions } from './ai';
import { resolveEpoch } from './epoch';
import { effectiveMigrationCostBytes, scoreFit } from './fit';
import { buildRunReview } from './review';
import { computeRunScore } from './score';
import type { CoopAction, CoopState } from './types';

function cloneState(state: CoopState): CoopState {
    return {
        ...state,
        wallets: state.wallets.map(wallet => ({ ...wallet })),
        seats: state.seats.map(seat => ({ ...seat })),
        schemeHealth: { ...state.schemeHealth },
        log: [...state.log],
        lastFitBreakdown: state.lastFitBreakdown ? { ...state.lastFitBreakdown } : null,
        runReview: state.runReview
            ? {
                  ...state.runReview,
                  credit: state.runReview.credit.map(line => ({ ...line })),
                  wallets: state.runReview.wallets.map(wallet => ({ ...wallet })),
                  lessons: [...state.runReview.lessons]
              }
            : null
    };
}

function allHumansReady(state: CoopState): boolean {
    const humans = state.seats.filter(seat => !seat.isAI);
    if (humans.length === 0) return state.seats.every(seat => seat.ready);
    return humans.every(seat => seat.ready);
}

function seatName(state: CoopState, seatIndex: number): string | null {
    const seat = state.seats.find(entry => entry.slotIndex === seatIndex);
    return seat?.name?.trim() ? seat.name : null;
}

function applyChooseScheme(state: CoopState, action: Extract<CoopAction, { type: 'chooseScheme' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    wallet.chosenScheme = action.scheme;
    wallet.stagedBy = seatName(state, action.seatIndex);
    const breakdown = scoreFit(wallet.archetype, action.scheme);
    breakdown.walletId = wallet.id;
    state.lastFitBreakdown = breakdown;
    state.sequence += 1;
    return state;
}

function allWalletsMigrated(state: CoopState): boolean {
    return state.wallets.length > 0 && state.wallets.every(w => w.migrated);
}

function applyWinIfComplete(state: CoopState): CoopState {
    if (state.phase === 'won' || !allWalletsMigrated(state)) return state;
    state.phase = 'won';
    state.runScore = computeRunScore(state);
    state.runReview = buildRunReview(state);
    state.log.push({
        epoch: state.epoch,
        kind: 'epoch-start',
        detail: `Portfolio fully migrated at epoch ${state.epoch} — run complete (${state.runScore.label}).`
    });
    return state;
}

function migrationsRemaining(state: CoopState): number | null {
    if (state.migrationsPerEpoch === null) return null;
    return Math.max(0, state.migrationsPerEpoch - state.migrationsThisEpoch);
}

function applyMigrate(state: CoopState, action: Extract<CoopAction, { type: 'migrate' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    const remaining = migrationsRemaining(state);
    if (remaining !== null && remaining <= 0) return state;
    const scheme = wallet.chosenScheme;
    if (!scheme || scheme === 'schnorr') return state;
    const cost = effectiveMigrationCostBytes(scheme, state.schemeHealth[scheme] ?? 100, state.healthCostThreshold);
    if (cost > state.blockBytesRemaining) return state;
    state.blockBytesRemaining -= cost;
    state.totalBytesSpent += cost;
    state.migrationsThisEpoch += 1;
    wallet.scheme = scheme;
    wallet.migrated = true;
    wallet.stagedBy = null;
    wallet.migratedAtEpoch = state.epoch;
    wallet.bytesSpent = cost;
    const fit = scoreFit(wallet.archetype, scheme).total;
    const actor = seatName(state, action.seatIndex);
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'migrated',
        detail: actor
            ? `${actor} migrated ${wallet.label} to ${scheme} (fit ${fit}/100).`
            : `${wallet.label} migrated to ${scheme} (fit ${fit}/100).`
    });
    return applyWinIfComplete(state);
}

function applyResearch(state: CoopState, action: Extract<CoopAction, { type: 'research' }>) {
    if (state.researchPool <= 0) return state;
    const current = state.schemeHealth[action.scheme] ?? 100;
    if (current >= 100) return state;
    const nextHealth = Math.min(100, current + 8);
    const actor = seatName(state, action.seatIndex);
    state.researchPool -= 1;
    state.schemeHealth[action.scheme] = nextHealth;
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'researched',
        detail: actor
            ? `${actor} researched ${action.scheme} → health ${nextHealth}/100.`
            : `Research raised ${action.scheme} health to ${nextHealth}/100.`
    });
    return state;
}

function applyMarkReady(state: CoopState, action: Extract<CoopAction, { type: 'markReady' }>) {
    const seat = state.seats.find(entry => entry.slotIndex === action.seatIndex);
    if (!seat || seat.ready) return state;
    seat.ready = true;
    state.sequence += 1;
    return state;
}

function applyUnmarkReady(state: CoopState, action: Extract<CoopAction, { type: 'unmarkReady' }>) {
    const seat = state.seats.find(entry => entry.slotIndex === action.seatIndex);
    if (!seat || !seat.ready) return state;
    seat.ready = false;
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
    if (action.type === 'unmarkReady') {
        next = applyUnmarkReady(next, action);
        return next;
    }
    if (action.type === 'runAiTurn') {
        const aiActions = collectAiActions(next);
        for (const aiAction of aiActions) {
            next = reduce(next, aiAction);
        }
        return applyWinIfComplete(next);
    }
    if (action.type === 'advanceEpoch') {
        if (!allHumansReady(next) && next.seats.some(seat => !seat.isAI)) return state;
        // Ensure AI finished planning before epoch rolls.
        next = reduce(next, { type: 'runAiTurn' });
        if (next.phase === 'won' || next.phase === 'lost') return next;
        if (!next.seats.every(seat => seat.ready)) {
            for (const seat of next.seats) {
                if (!seat.ready) seat.ready = true;
            }
        }
        return resolveEpoch(next);
    }
    return state;
}

/** Record every AI turn and epoch resolution of a full AI game (for animated Practice demo). */
export function recordFullAiGame(initial: CoopState): CoopState[] {
    const frames: CoopState[] = [initial];
    let state = initial;
    let guard = 0;
    while (state.phase !== 'won' && state.phase !== 'lost' && guard < 40) {
        const afterAi = reduce(state, { type: 'runAiTurn' });
        if (afterAi.sequence !== state.sequence || afterAi.phase !== state.phase) {
            frames.push(afterAi);
        }
        state = afterAi;
        if (state.phase === 'won' || state.phase === 'lost') break;
        state = reduce(state, { type: 'advanceEpoch' });
        frames.push(state);
        guard += 1;
    }
    return frames;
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
