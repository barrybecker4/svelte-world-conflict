import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { PartyLayoutError } from '@dnd/game-core/party/partyLayout';
import { executePartyAction } from './partyRouteHandler';
import { VersionConflictError } from '../storage/GameStorage';
import type { GameStorage } from '../storage/GameStorage';

function activeGame(): GameRecord {
    return {
        gameId: 'dnd-party',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Host', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'Guest', color: '#00f', isAI: false }
        ],
        slotClaims: { '0': 'claim-host', '1': 'claim-guest' },
        connectedSlots: { '0': true, '1': true },
        connectedAt: { '0': Date.now(), '1': Date.now() },
        dnd: {
            scenarioId: 'test',
            sheets: { '0': { name: 'Host' } as never, '1': { name: 'Guest' } as never },
            party: {
                groups: [{ id: 'g1', threadId: 't1', memberSlots: [0, 1], visibleThreadIds: ['t1'] }],
                activeThreadBySlot: { '0': 't1', '1': 't1' }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        lastUpdateAt: 1000
    };
}

describe('executePartyAction', () => {
    it('rejects missing claim auth', async () => {
        const game = activeGame();
        const storage = {} as GameStorage;
        const result = await executePartyAction(
            storage,
            game,
            { playerSlot: 0 },
            () => ({ id: 'm1', t: 1, authorSlot: 'DM', kind: 'system', threadId: 't1', text: 'x' }),
            undefined
        );
        expect(result).toEqual({ ok: false, status: 400, error: 'claimId is required' });
    });

    it('maps PartyLayoutError to 400', async () => {
        const game = activeGame();
        const storage = {
            saveGameWithRetry: vi.fn().mockImplementation(async (_id: string, mutate: (g: GameRecord) => void) => {
                mutate(game);
                return game;
            })
        } as unknown as GameStorage;
        const result = await executePartyAction(
            storage,
            game,
            { playerSlot: 0, claimId: 'claim-host' },
            () => {
                throw new PartyLayoutError('bad layout');
            },
            undefined
        );
        expect(result).toEqual({ ok: false, status: 400, error: 'bad layout' });
    });

    it('maps VersionConflictError to 409', async () => {
        const game = activeGame();
        const storage = {
            saveGameWithRetry: vi
                .fn()
                .mockRejectedValue(new VersionConflictError('dnd-party', 'Game was modified. Please retry.'))
        } as unknown as GameStorage;
        const result = await executePartyAction(
            storage,
            game,
            { playerSlot: 0, claimId: 'claim-host' },
            () => ({ id: 'm1', t: 1, authorSlot: 'DM', kind: 'system', threadId: 't1', text: 'ok' }),
            undefined
        );
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.status).toBe(409);
        }
    });
});
