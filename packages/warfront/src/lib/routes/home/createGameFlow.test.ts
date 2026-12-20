// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reroute } from '../../../hooks';
import { createAndEnterGame } from './createGameFlow';
import type { CreateGameResponse } from '#lib/client/net/GameApiClient.js';

describe('createAndEnterGame', () => {
    afterEach(() => sessionStorage.clear());

    const detail = {
        playerSlots: [{ slotIndex: 0, type: 'Set' }],
        settings: {
            arenaId: 'frostRift' as const,
            fogOfWar: true,
            gameSpeed: 1,
            unitCap: 100,
            scorchedEarthFade: 'never' as const,
            matchMode: 'ffa' as const
        }
    };

    it('persists creator and navigates on success', async () => {
        const result: CreateGameResponse = {
            gameId: 'wf_abc',
            status: 'PENDING',
            player: {
                slotIndex: 0,
                teamId: 0,
                name: 'Alpha',
                color: '#fff',
                isAI: false,
                eliminated: false,
                unitsBuilt: 0,
                unitsLost: 0,
                unitsKilled: 0,
                structuresBuilt: 0,
                structuresLost: 0,
                structuresKilled: 0
            },
            playerSlotIndex: 0
        };
        const createGame = vi.fn(async () => result);
        const saveCreator = vi.fn();
        const navigate = vi.fn<(path: string) => Promise<void>>().mockResolvedValue(undefined);

        const outcome = await createAndEnterGame('Alpha', detail, {
            createGame,
            saveCreator,
            navigate
        });

        expect(outcome).toEqual({ ok: true, result });
        expect(saveCreator).toHaveBeenCalledWith('wf_abc', {
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Alpha',
            isCreator: true
        });
        expect(navigate).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^\/play\/[^/]+$/));
        const url = new URL(navigate.mock.calls[0][0], location.origin);
        expect(url.pathname).not.toContain(result.gameId);
        expect(reroute({ url })).toBe(`/game/${result.gameId}`);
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
