import { describe, expect, it } from 'vitest';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import {
    MAX_PLAYER_EVENT_HISTORY,
    appendPlayerEventHistory
} from '#lib/game/utils/playerEventHistory.js';

function makeEvent(id: string, message = id): PlayerEventPayload {
    return {
        id,
        timestamp: Date.now(),
        playerSlotIndex: 0,
        playerName: 'Ada',
        playerToken: 'rocket',
        eventType: 'roll-dice',
        message
    };
}

describe('appendPlayerEventHistory', () => {
    it('prepends new events newest-first and preserves prior history', () => {
        const state = { playerEventHistory: [makeEvent('old')] } as GalactopolyGameStateData;

        appendPlayerEventHistory(state, [makeEvent('a'), makeEvent('b')]);

        expect(state.playerEventHistory?.map(e => e.id)).toEqual(['b', 'a', 'old']);
    });

    it('skips duplicate event ids', () => {
        const state = { playerEventHistory: [makeEvent('a')] } as GalactopolyGameStateData;

        appendPlayerEventHistory(state, [makeEvent('a'), makeEvent('b')]);

        expect(state.playerEventHistory?.map(e => e.id)).toEqual(['b', 'a']);
    });

    it(`caps history at ${MAX_PLAYER_EVENT_HISTORY} newest events`, () => {
        const state = {
            playerEventHistory: Array.from({ length: MAX_PLAYER_EVENT_HISTORY }, (_, i) =>
                makeEvent(`existing-${i}`)
            )
        } as GalactopolyGameStateData;

        appendPlayerEventHistory(state, [makeEvent('newest')]);

        expect(state.playerEventHistory).toHaveLength(MAX_PLAYER_EVENT_HISTORY);
        expect(state.playerEventHistory?.[0]?.id).toBe('newest');
        expect(state.playerEventHistory?.some(e => e.id === `existing-${MAX_PLAYER_EVENT_HISTORY - 1}`)).toBe(
            false
        );
    });

    it('no-ops when there are no new events', () => {
        const state = {} as GalactopolyGameStateData;
        appendPlayerEventHistory(state, undefined);
        appendPlayerEventHistory(state, []);
        expect(state.playerEventHistory).toBeUndefined();
    });
});
