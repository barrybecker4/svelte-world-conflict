import { describe, expect, it, vi } from 'vitest';
import { createAndEnterGame } from './createGameFlow';
import type { CreateGameResponse } from '#lib/client/api/GameApiClient.js';
import type { GameSettings } from '#lib/game/entities/gameTypes.js';

describe('createAndEnterGame', () => {
    const detail = {
        playerSlots: [{ slotIndex: 0, type: 'Set' as const, name: 'Alpha' }],
        settings: {
            boardPreset: 'medium',
            speed: 1,
            snakeThickness: 10,
            growthPerFood: 1,
            turnAngleDegrees: 90,
            foodCount: 1,
            foodKind: 'apple',
            wrapBoard: false,
            headOnMode: 'mutual',
            totalRounds: 1
        } as GameSettings
    };

    it('persists creator and navigates on success', async () => {
        const result: CreateGameResponse = {
            gameId: 'sn_abc',
            status: 'PENDING',
            player: { slotIndex: 0, name: 'Alpha' },
            playerSlotIndex: 0
        };
        const createGame = vi.fn(async () => result);
        const saveCreator = vi.fn();
        const navigate = vi.fn(async () => undefined);

        const outcome = await createAndEnterGame('Alpha', detail, {
            createGame,
            saveCreator,
            navigate
        });

        expect(outcome).toEqual({ ok: true, result });
        expect(saveCreator).toHaveBeenCalledWith('sn_abc', {
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Alpha',
            isCreator: true
        });
        expect(navigate).toHaveBeenCalledWith('/game/sn_abc');
    });

    it('returns error without navigating on failure', async () => {
        const createGame = vi.fn(async () => {
            throw new Error('boom');
        });
        const saveCreator = vi.fn();
        const navigate = vi.fn(async () => undefined);

        const outcome = await createAndEnterGame('Alpha', detail, {
            createGame,
            saveCreator,
            navigate
        });

        expect(outcome).toEqual({ ok: false, error: 'boom' });
        expect(saveCreator).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
    });
});
