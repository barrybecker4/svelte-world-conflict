import { describe, expect, it, vi } from 'vitest';
import { MatchSession } from '$lib/client/gameSession/MatchSession';
import { makeTestState } from '$lib/game/state/testStateFactory';

function makeHooks() {
    return {
        getLocalSlotIndex: () => 0,
        onState: vi.fn(),
        onVision: vi.fn(),
        onConnected: vi.fn(),
        onRoomError: vi.fn(),
        onClearGhosts: vi.fn(),
        onRefreshSelection: vi.fn(),
        onShowResultOverlayImmediate: vi.fn(),
        onScheduleResultOverlay: vi.fn(),
        effectSinks: {
            playSound: vi.fn(),
            setBuildHum: vi.fn(),
            toast: vi.fn(),
            now: () => 0
        }
    };
}

describe('MatchSession.handleGameAction', () => {
    it('requests one room snapshot on seq gap and never calls getGame', () => {
        const hooks = makeHooks();
        const session = new MatchSession(hooks);
        session.syncClient.reset(makeTestState(2));

        const requestSnapshot = vi.spyOn(session.roomClient, 'requestSnapshot').mockImplementation(() => {});
        vi.spyOn(session.roomClient, 'isConnected').mockReturnValue(true);

        session.handleGameAction(5, { type: 'tickFrame' });
        session.handleGameAction(6, { type: 'tickFrame' });
        session.handleGameAction(7, { type: 'tickFrame' });

        expect(requestSnapshot).toHaveBeenCalledOnce();
        expect(hooks.onRoomError).not.toHaveBeenCalled();
    });

    it('ignores duplicate actions without requesting a snapshot', () => {
        const hooks = makeHooks();
        const session = new MatchSession(hooks);
        session.syncClient.reset(makeTestState(2));

        const requestSnapshot = vi.spyOn(session.roomClient, 'requestSnapshot').mockImplementation(() => {});
        vi.spyOn(session.roomClient, 'isConnected').mockReturnValue(true);

        expect(session.syncClient.applyAction(1, { type: 'tickFrame' })).toBe('ok');
        session.handleGameAction(1, { type: 'tickFrame' });

        expect(requestSnapshot).not.toHaveBeenCalled();
    });

    it('does not request a snapshot after the match is finished', () => {
        const hooks = makeHooks();
        const session = new MatchSession(hooks);
        const state = makeTestState(2);
        state.phase = 'finished';
        session.syncClient.reset(state);

        const requestSnapshot = vi.spyOn(session.roomClient, 'requestSnapshot').mockImplementation(() => {});
        vi.spyOn(session.roomClient, 'isConnected').mockReturnValue(true);

        session.handleGameAction(99, { type: 'tickFrame' });

        expect(requestSnapshot).not.toHaveBeenCalled();
    });

    it('surfaces a room error when a gap occurs while disconnected', () => {
        const hooks = makeHooks();
        const session = new MatchSession(hooks);
        session.syncClient.reset(makeTestState(2));

        const requestSnapshot = vi.spyOn(session.roomClient, 'requestSnapshot').mockImplementation(() => {});
        vi.spyOn(session.roomClient, 'isConnected').mockReturnValue(false);

        session.handleGameAction(5, { type: 'tickFrame' });

        expect(requestSnapshot).not.toHaveBeenCalled();
        expect(hooks.onRoomError).toHaveBeenCalledOnce();
    });
});
