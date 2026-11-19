import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    startWaitingRoomGame: vi.fn(),
    leaveWaitingRoomGame: vi.fn(),
    clearWaitingRoomCreator: vi.fn()
}));

vi.mock('#lib/composables/waitingRoomApi.js', () => ({
    startWaitingRoomGame: mocks.startWaitingRoomGame,
    leaveWaitingRoomGame: mocks.leaveWaitingRoomGame
}));

vi.mock('#lib/composables/waiting-room/waitingRoomCreator.js', () => ({
    clearWaitingRoomCreator: mocks.clearWaitingRoomCreator,
    loadWaitingRoomCreator: vi.fn()
}));

import {
    performLeaveWaitingRoomRequest,
    performStartWaitingRoomGame,
    requireWaitingRoomActiveStatus
} from '../waitingRoomActions';

describe('waitingRoomActions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('requireWaitingRoomActiveStatus throws when not ACTIVE', () => {
        expect(() => requireWaitingRoomActiveStatus(undefined)).toThrow('ACTIVE');
        expect(() => requireWaitingRoomActiveStatus('LOBBY')).toThrow('ACTIVE');
        requireWaitingRoomActiveStatus('ACTIVE');
    });

    it('performStartWaitingRoomGame propagates API errors', async () => {
        mocks.startWaitingRoomGame.mockResolvedValue({ status: 'LOBBY' });
        await expect(performStartWaitingRoomGame('g1')).rejects.toThrow('ACTIVE');
    });

    it('performStartWaitingRoomGame resolves when status is ACTIVE', async () => {
        mocks.startWaitingRoomGame.mockResolvedValue({ status: 'ACTIVE' });
        await performStartWaitingRoomGame('g1');
        expect(mocks.startWaitingRoomGame).toHaveBeenCalledWith('g1');
    });

    it('performLeaveWaitingRoomRequest clears creator on success', async () => {
        mocks.leaveWaitingRoomGame.mockResolvedValue(null);
        await expect(performLeaveWaitingRoomRequest('g1', 'p1')).resolves.toEqual({});
        expect(mocks.clearWaitingRoomCreator).toHaveBeenCalledWith('g1');
    });

    it('performLeaveWaitingRoomRequest returns serverError without clearing creator', async () => {
        mocks.leaveWaitingRoomGame.mockResolvedValue({ error: 'no room' });
        await expect(performLeaveWaitingRoomRequest('g1', 'p1')).resolves.toEqual({ serverError: 'no room' });
        expect(mocks.clearWaitingRoomCreator).not.toHaveBeenCalled();
    });
});
