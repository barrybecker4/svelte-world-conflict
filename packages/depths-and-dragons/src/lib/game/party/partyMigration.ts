import type { DndGameState, GameRecord } from '../types';
import { createUnifiedPartyLayout, MAIN_THREAD_ID } from './partyLayout';

export function ensurePartyLayout(state: DndGameState): void {
    const slots = Object.keys(state.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));

    if (!state.party) {
        state.party = createUnifiedPartyLayout(slots);
    }

    for (const m of state.chatTail) {
        if (!m.threadId) m.threadId = MAIN_THREAD_ID;
    }
}

export function ensureGameParty(game: GameRecord): void {
    ensurePartyLayout(game.dnd);
}
