import { describe, expect, it, vi } from 'vitest';
import { PendingVersionConflictError } from '../../shared';
import { createNamedSeatLeaveHandler } from './namedSeatLeave';

function fixture() {
    const game = {
        status: 'PENDING',
        lastUpdateAt: 100,
        hostSlotIndex: 2,
        masterSlotIndex: 2,
        players: [
            { slotIndex: 0, name: 'Pat', role: 'guesser' },
            { slotIndex: 1, name: 'Computer', isAI: true },
            { slotIndex: 2, name: 'Host', userId: 'id', color: 'blue', role: 'master' },
            { slotIndex: 3, name: '' },
            { slotIndex: 4, name: 'Ada', role: 'guesser' }
        ],
        rematchArrivedSlots: [0, 2, 4],
        pendingConfiguration: {
            playerSlots: [{ slotIndex: 2, type: 'Set', name: 'Host', reservedFor: 'Old' }]
        }
    };
    const storage = {
        loadGame: vi.fn(async () => game),
        saveGame: vi.fn(async (_next: typeof game, _version?: number) => {}),
        deleteGame: vi.fn(async (_id: string) => {})
    };
    const notifyRosterChange = vi.fn(async () => {});
    const notifyClosed = vi.fn(async () => {});
    const options = { createStorage: () => storage, notifyRosterChange, notifyClosed };
    const post = (slotIndex: unknown, disconnect = false) =>
        createNamedSeatLeaveHandler(options, disconnect ? 'disconnect' : 'leave')({
            params: { gameId: 'room' },
            platform: {},
            request: new Request('http://localhost/leave', {
                method: 'POST',
                body: JSON.stringify(disconnect ? { type: 'disconnect', playerId: String(slotIndex) } : { slotIndex })
            })
        });
    return { game, storage, notifyRosterChange, notifyClosed, post };
}

describe('pending named-seat leave', () => {
    it('moves hosting clockwise, not the role, and reopens both seat representations', async () => {
        const { post, game, storage, notifyRosterChange, notifyClosed } = fixture();
        expect((await post(2)).status).toBe(200);
        const [[next, version]] = storage.saveGame.mock.calls;
        expect(version).toBe(100);
        expect(next.lastUpdateAt).toBeGreaterThan(version!);
        expect(next.hostSlotIndex).toBe(4);
        expect(next.masterSlotIndex).toBe(2);
        expect(next.players[2]).toEqual({ slotIndex: 2, name: '', color: 'blue', role: 'master' });
        expect(next.players[4]).toEqual(game.players[4]);
        expect(next.pendingConfiguration.playerSlots).toEqual([{ slotIndex: 2, type: 'Open' }]);
        expect(next.rematchArrivedSlots).toEqual([0, 4]);
        expect(notifyRosterChange).toHaveBeenCalledWith(next, false);
        expect(notifyClosed).not.toHaveBeenCalled();
    });

    it('skips unconfirmed humans and wraps around on pending disconnect', async () => {
        const { game, post, storage } = fixture();
        game.rematchArrivedSlots = [0, 2];
        expect(await (await post(2, true)).json()).toEqual({ ok: true });
        expect(storage.saveGame.mock.calls[0][0].hostSlotIndex).toBe(0);
    });

    it('keeps the existing host when another human leaves', async () => {
        const { post, storage } = fixture();
        await post(0);
        expect(storage.saveGame.mock.calls[0][0].hostSlotIndex).toBe(2);
    });

    it('deletes via storage and notifies closure only when no confirmed human remains', async () => {
        const { game, post, storage, notifyClosed, notifyRosterChange } = fixture();
        game.rematchArrivedSlots = [2];
        expect(await (await post(2)).json()).toEqual({ success: true, gameDeleted: true });
        expect(storage.deleteGame).toHaveBeenCalledWith('room');
        expect(storage.saveGame).not.toHaveBeenCalled();
        expect(notifyClosed).toHaveBeenCalledWith('room');
        expect(notifyRosterChange).not.toHaveBeenCalled();
    });

    it.each([undefined, null, '2', -1, 1.2, 1, 3, 7])('rejects invalid or non-human slot %s', async slot => {
        const { post, storage } = fixture();
        expect((await post(slot)).status).toBe(400);
        expect(storage.saveGame).not.toHaveBeenCalled();
        expect(storage.deleteGame).not.toHaveBeenCalled();
    });

    it('rejects active-game leave and ignores its disconnect', async () => {
        const { game, post, storage } = fixture();
        game.status = 'ACTIVE';
        expect((await post(2)).status).toBe(400);
        expect((await post(2, true)).status).toBe(200);
        expect(storage.saveGame).not.toHaveBeenCalled();
        expect(storage.deleteGame).not.toHaveBeenCalled();
    });

    it('does not retry a stale slot against a new occupant or publish a failed change', async () => {
        const { post, storage, notifyRosterChange, notifyClosed } = fixture();
        storage.saveGame.mockRejectedValueOnce(new PendingVersionConflictError(100, 200));
        expect((await post(2)).status).toBe(409);
        expect(storage.saveGame).toHaveBeenCalledOnce();
        expect(notifyRosterChange).not.toHaveBeenCalled();
        expect(notifyClosed).not.toHaveBeenCalled();
    });

    it('does not delete when a human arrives between the last leave and deletion', async () => {
        const { game, post, storage, notifyClosed } = fixture();
        storage.loadGame.mockResolvedValueOnce({ ...game, rematchArrivedSlots: [2] });
        expect((await post(2)).status).toBe(409);
        expect(storage.deleteGame).not.toHaveBeenCalled();
        expect(notifyClosed).not.toHaveBeenCalled();
    });
});
