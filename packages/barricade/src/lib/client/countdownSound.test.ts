import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state.js';
import { PLAYER_COLORS, DEFAULT_TURN_SECONDS } from '#lib/game/constants.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import {
    INITIAL_COUNTDOWN_SOUND_STATE,
    barricadeCountdownSessionKey,
    stepBarricadeCountdownSound
} from './countdownSound';

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const players: Player[] = [
        { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
        { slotIndex: 1, name: 'Guest', color: PLAYER_COLORS[1], isAI: false }
    ];
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        players,
        barricade: createInitialState(),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        turnSeconds: DEFAULT_TURN_SECONDS,
        turnEndsAt: null,
        ...overrides
    };
}

describe('countdownSound', () => {
    it('builds a stable session key', () => {
        const game = makeGame({ turnEndsAt: 61_000 });
        expect(barricadeCountdownSessionKey(game)).toBe(`0:61000`);
    });

    it('plays tick sounds in the warning window for the active local player', () => {
        const game = makeGame({ turnEndsAt: 1_000_005 });
        const result = stepBarricadeCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            mySlotIndex: 0,
            now: 1_000_000
        });
        expect(result.action).toBe('tick');
    });

    it('does not tick for the opponent on their turn', () => {
        const game = makeGame({ turnEndsAt: 1_000_005 });
        const result = stepBarricadeCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            mySlotIndex: 1,
            now: 1_000_000
        });
        expect(result.action).toBeNull();
    });

    it('does not tick above the warning window', () => {
        const game = makeGame({ turnEndsAt: 1_020_000 });
        const result = stepBarricadeCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            mySlotIndex: 0,
            now: 1_000_000
        });
        expect(result.action).toBeNull();
    });

    it('plays time-up once when countdown reaches zero', () => {
        const game = makeGame({ turnEndsAt: 1_000_000 });
        const armed = stepBarricadeCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            mySlotIndex: 0,
            now: 999_994
        });
        const done = stepBarricadeCountdownSound(armed.state, {
            currentTick: 2,
            game,
            uiPhase: 'playing',
            mySlotIndex: 0,
            now: 1_000_000
        });
        expect(done.action).toBe('timeUp');
    });

    it('resets outside playing phase', () => {
        const game = makeGame({ turnEndsAt: 1_000_005 });
        const result = stepBarricadeCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'waiting',
            mySlotIndex: 0,
            now: 1_000_000
        });
        expect(result.state).toEqual(INITIAL_COUNTDOWN_SOUND_STATE);
        expect(result.action).toBeNull();
    });
});
