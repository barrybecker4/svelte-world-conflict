import { schemeDisplayName } from '../displayNames';
import { SeededRandom } from '../random/seededRandom';
import { buildRunReview } from './review';
import { computeRunScore, portfolio } from './score';
import type { CoopState, EpochEvent, EpochEventKind, Wallet } from './types';
import { drawWarning, warningEvent } from './warnings';

const EVENT_KINDS: EpochEventKind[] = ['backup-restored', 'lattice-paper', 'hash-speedup', 'fee-spike'];

const EVENT_DETAIL: Record<EpochEventKind, string> = {
    'backup-restored': 'A wallet restored from backup — naive restore risks reuse (SHRINCS lesson).',
    'lattice-paper': `A new lattice paper lands — ${schemeDisplayName('ml-dsa')} / ${schemeDisplayName('falcon')} health dips slightly.`,
    'hash-speedup': `Hash hardware got faster — ${schemeDisplayName('slh-dsa')} looks a bit more practical.`,
    'fee-spike': 'Fee spike — less room for migrations. The refill floor is 4,000 B.'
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

export function exposureLoss(wallet: Wallet, quantumLevel: number, fraction = 0.25): number {
    if (wallet.migrated || wallet.shielded || quantumLevel < wallet.exposure || wallet.value <= 0) return 0;
    return Math.min(wallet.value, Math.max(1, Math.floor(wallet.value * fraction)));
}

function applyShorLoss(state: CoopState): EpochEvent[] {
    const events: EpochEvent[] = [];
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
        const loss = exposureLoss(wallet, state.quantumLevel, state.shorLossFraction);
        if (!loss) continue;
        wallet.value -= loss;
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

/** Called on a private copy, both after a migration and at the clock deadline. */
export function finishIfNeeded(state: CoopState): CoopState {
    const complete = state.wallets.length > 0 && state.wallets.every(wallet => wallet.migrated);
    const qDay = state.quantumLevel >= state.qDayThreshold;
    if (!complete && !qDay && state.epoch < state.maxEpochs) return state;

    const { saved, target, total } = portfolio(state);
    state.phase = total > 0 && saved >= target ? 'won' : 'lost';
    state.runScore = state.phase === 'won' ? computeRunScore(state) : null;
    state.runReview = buildRunReview(state);
    const reason = complete ? 'All wallets migrated' : qDay ? 'Q-Day arrived' : 'Time ran out';
    state.log.push({
        epoch: state.epoch,
        kind: 'epoch-start',
        detail: `${reason} — run complete. Saved ${saved}/${total} value (target ${target}). ${state.runScore?.label ?? 'Loss'}.`
    });
    return state;
}

/** The same seed deals the same events each round, regardless of planning actions. */
export function resolveEpoch(state: CoopState): CoopState {
    if (state.phase === 'won' || state.phase === 'lost') return state;
    const next = cloned(state);
    next.phase = 'resolving';
    next.epoch += 1;
    next.quantumLevel += 1;
    next.sequence += 1;
    next.migrationsThisEpoch = 0;
    next.migrationActorsThisEpoch = [];

    const random = new SeededRandom(next.seed + next.epoch * 997);
    const kind = EVENT_KINDS[random.nextInt(EVENT_KINDS.length)]!;
    applyDrawnEvent(next, kind);
    refillBlockBytes(next);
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
    next.phase = 'planning';
    return finishIfNeeded(next);
}
