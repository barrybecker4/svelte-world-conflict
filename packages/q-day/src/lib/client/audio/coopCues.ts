import type { CoopState, EpochEvent } from '../../core/coop/types.js';
import { SOUNDS, type SoundType } from './sounds';

const EPOCH_EVENT_KINDS = new Set(['backup-restored', 'lattice-paper', 'hash-speedup', 'fee-spike']);

function newLogEntries(prev: CoopState, next: CoopState): EpochEvent[] {
    if (next.log.length <= prev.log.length) return [];
    return next.log.slice(prev.log.length);
}

function walletsPlanned(prev: CoopState, next: CoopState): boolean {
    return next.wallets.some((wallet, index) => {
        const before = prev.wallets[index];
        if (!before || wallet.migrated) return false;
        return Boolean(
            wallet.chosenScheme && wallet.chosenScheme !== 'schnorr' && wallet.chosenScheme !== before.chosenScheme
        );
    });
}

function walletsMigrated(prev: CoopState, next: CoopState): boolean {
    return next.wallets.some((wallet, index) => wallet.migrated && !prev.wallets[index]?.migrated);
}

function seatBecameReady(prev: CoopState, next: CoopState): boolean {
    return next.seats.some((seat, index) => seat.ready && !prev.seats[index]?.ready);
}

function pushUnique(cues: SoundType[], sound: SoundType): void {
    if (cues[cues.length - 1] === sound) return;
    if (cues.includes(sound) && sound !== SOUNDS.GAME_WON && sound !== SOUNDS.GAME_LOST) return;
    cues.push(sound);
}

/** Map a co-op / practice state change onto a short SFX sequence. */
export function soundsForCoopTransition(prev: CoopState, next: CoopState): SoundType[] {
    if (next.seed !== prev.seed) return [];
    if (next.sequence < prev.sequence) return [];

    const entries = newLogEntries(prev, next);
    const kinds = new Set(entries.map(entry => entry.kind));
    const cues: SoundType[] = [];

    if (walletsPlanned(prev, next)) pushUnique(cues, SOUNDS.PLAN);
    if (kinds.has('claimed')) pushUnique(cues, SOUNDS.CLAIM);
    if (kinds.has('researched')) pushUnique(cues, SOUNDS.RESEARCH);
    if (kinds.has('relay-boost')) pushUnique(cues, SOUNDS.BOOST);
    if (kinds.has('ping')) pushUnique(cues, SOUNDS.PING);
    if (kinds.has('shielded') && next.quantumLevel === prev.quantumLevel) {
        pushUnique(cues, SOUNDS.SHIELD);
    }
    if (walletsMigrated(prev, next) || kinds.has('migrated')) pushUnique(cues, SOUNDS.MIGRATE);
    if (seatBecameReady(prev, next)) pushUnique(cues, SOUNDS.READY);

    if (next.quantumLevel > prev.quantumLevel) pushUnique(cues, SOUNDS.CLOCK);
    if ([...kinds].some(kind => EPOCH_EVENT_KINDS.has(kind))) pushUnique(cues, SOUNDS.EVENT);
    if (kinds.has('warning')) pushUnique(cues, SOUNDS.WARNING);
    if (kinds.has('shor-loss')) pushUnique(cues, SOUNDS.SHOR_LOSS);
    if (kinds.has('shielded') && next.quantumLevel > prev.quantumLevel) {
        pushUnique(cues, SOUNDS.SHIELD);
    }

    const ended = (next.phase === 'won' || next.phase === 'lost') && next.phase !== prev.phase;
    const trimmed = cues.slice(0, 6);
    if (ended) trimmed.push(next.phase === 'won' ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST);
    return trimmed;
}
