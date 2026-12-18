import { schemeDisplayName } from '../displayNames';
import { SeededRandom } from '../random/seededRandom';
import { buildRunReview } from './review';
import { computeRunScore } from './score';
import type { CoopState, EpochEvent, EpochEventKind } from './types';
import { drawWarning, warningEvent } from './warnings';

const EVENT_KINDS: EpochEventKind[] = ['backup-restored', 'lattice-paper', 'hash-speedup', 'fee-spike'];

const EVENT_DETAIL: Record<EpochEventKind, string> = {
    'backup-restored': 'A wallet restored from backup — naive restore risks reuse (SHRINCS lesson).',
    'lattice-paper': `A new lattice paper lands — ${schemeDisplayName('ml-dsa')} / ${schemeDisplayName('falcon')} health dips slightly.`,
    'hash-speedup': `Hash hardware got faster — ${schemeDisplayName('slh-dsa')} looks a bit more practical.`,
    'fee-spike': 'Fee spike — block-byte budget shrinks next epoch.'
};

function cloned(state: CoopState): CoopState {
    return {
        ...state,
        wallets: state.wallets.map(wallet => ({
            ...wallet,
            claimedBySeat: null
        })),
        seats: state.seats.map(seat => ({ ...seat, ready: false, abilityUsedThisEpoch: false })),
        schemeHealth: { ...state.schemeHealth },
        log: [...state.log],
        pings: [...state.pings]
    };
}

function applyShorLoss(state: CoopState): EpochEvent[] {
    const events: EpochEvent[] = [];
    const fraction = state.shorLossFraction ?? 0.25;
    for (const wallet of state.wallets) {
        if (wallet.migrated) continue;
        if (wallet.shielded) {
            wallet.shielded = false;
            events.push({
                epoch: state.epoch,
                kind: 'shielded',
                detail: `${wallet.label} shield held — no Shor loss this epoch.`
            });
            continue;
        }
        if (state.quantumLevel < wallet.exposure) continue;
        const loss = Math.max(1, Math.floor(wallet.value * fraction));
        wallet.value = Math.max(0, wallet.value - loss);
        wallet.valueLostToExposure = (wallet.valueLostToExposure ?? 0) + loss;
        events.push({
            epoch: state.epoch,
            kind: 'shor-loss',
            detail: `${wallet.label} lost ${loss} value to quantum exposure (still on ${schemeDisplayName(wallet.scheme)}).`
        });
    }
    return events;
}

function applyDrawnEvent(state: CoopState, kind: EpochEventKind): void {
    if (kind === 'lattice-paper') {
        state.schemeHealth['ml-dsa'] = Math.max(40, state.schemeHealth['ml-dsa'] - 10);
        state.schemeHealth.falcon = Math.max(40, state.schemeHealth.falcon - 10);
    }
    if (kind === 'hash-speedup') {
        state.schemeHealth['slh-dsa'] = Math.min(100, state.schemeHealth['slh-dsa'] + 5);
    }
    if (kind === 'fee-spike') {
        state.blockBytesPerEpoch = Math.max(4000, Math.floor(state.blockBytesPerEpoch * 0.85));
    }
    if (kind === 'backup-restored') {
        state.schemeHealth.shrincs = Math.max(40, state.schemeHealth.shrincs - 5);
    }
}

function refillBlockBytes(state: CoopState): void {
    const carryMultiple = state.byteCarryMaxMultiple ?? 1;
    if (carryMultiple <= 1) {
        state.blockBytesRemaining = state.blockBytesPerEpoch;
        return;
    }
    const leftover = Math.max(0, state.blockBytesRemaining);
    const cap = state.blockBytesPerEpoch * carryMultiple;
    state.blockBytesRemaining = Math.min(cap, leftover + state.blockBytesPerEpoch);
}

function finishIfNeeded(state: CoopState): void {
    if (state.epoch < state.maxEpochs && state.quantumLevel < state.qDayThreshold) {
        state.phase = 'planning';
        return;
    }
    const startingTotal = state.wallets.reduce(
        (sum, wallet) => sum + wallet.value + (wallet.valueLostToExposure ?? 0),
        0
    );
    const migrated = state.wallets.filter(wallet => wallet.migrated).reduce((sum, wallet) => sum + wallet.value, 0);
    const ratio = startingTotal === 0 ? 0 : migrated / startingTotal;
    if (ratio < 0.5) {
        state.phase = 'lost';
        state.runScore = null;
        state.runReview = buildRunReview(state);
        state.log.push({
            epoch: state.epoch,
            kind: 'epoch-start',
            detail: `Q-Day arrived — only ${Math.round(ratio * 100)}% migrated. Loss.`
        });
        return;
    }
    state.phase = 'won';
    state.runScore = computeRunScore(state);
    state.runReview = buildRunReview(state);
    state.log.push({
        epoch: state.epoch,
        kind: 'epoch-start',
        detail: `Q-Day arrived — team saved ${Math.round(ratio * 100)}% of value. ${state.runScore.label}.`
    });
}

/** Advance one epoch using SeededRandom from state.seed + sequence. */
export function resolveEpoch(state: CoopState): CoopState {
    const next = cloned(state);
    next.phase = 'resolving';
    next.epoch += 1;
    next.quantumLevel += 1;
    next.sequence += 1;
    next.migrationsThisEpoch = 0;
    next.migrationActorsThisEpoch = [];
    refillBlockBytes(next);

    const random = new SeededRandom(next.seed + next.sequence * 997);
    const kind = EVENT_KINDS[random.nextInt(EVENT_KINDS.length)]!;
    applyDrawnEvent(next, kind);
    next.log.push({
        epoch: next.epoch,
        kind,
        detail: EVENT_DETAIL[kind]
    });
    const warning = drawWarning(next, random);
    if (warning) {
        next.log.push(warningEvent(next, warning));
    }
    next.log.push(...applyShorLoss(next));
    finishIfNeeded(next);
    return next;
}
