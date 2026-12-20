import { describe, expect, it, vi } from 'vitest';
import {
    createNamedSeatEmptySeatFromColors,
    createNamedSeatLobbyReadyApplyJoin,
    isNamedSeatRosterReady,
    namedSeatPlayerFromColors
} from './namedSeatColorSeat';

const COLORS = ['#a', '#b', '#c'];

describe('namedSeatColorSeat', () => {
    it('builds a colored human seat', () => {
        expect(namedSeatPlayerFromColors(COLORS, 1, 'Ada')).toEqual({
            slotIndex: 1,
            name: 'Ada',
            color: '#b',
            isAI: false
        });
    });

    it('falls back to first color for out-of-range slots', () => {
        expect(namedSeatPlayerFromColors(COLORS, 99, 'Ada').color).toBe('#a');
    });

    it('builds empty seats for disconnect clearing', () => {
        const empty = createNamedSeatEmptySeatFromColors(COLORS);
        expect(empty(2, { slotIndex: 2, name: 'Gone', color: '#c', isAI: false })).toEqual({
            slotIndex: 2,
            name: '',
            color: '#c',
            isAI: false
        });
    });

    it('applyJoin activates when lobby is ready', () => {
        const activate = vi.fn();
        const applyJoin = createNamedSeatLobbyReadyApplyJoin({
            colors: COLORS,
            isLobbyReadyToStart: () => true,
            activateGameFromLobby: activate,
            now: () => 42
        });
        const game = {
            players: [
                { slotIndex: 0, name: 'Host', color: '#a', isAI: false },
                { slotIndex: 1, name: '', color: '#b', isAI: false }
            ]
        };
        const player = applyJoin(game, 'Joiner', 1);
        expect(player.name).toBe('Joiner');
        expect(game.players[1]?.name).toBe('Joiner');
        expect(activate).toHaveBeenCalledWith(game, 42);
    });

    it('records a replacement as arrived, preserves roles and waits for named rematch peers', () => {
        const activate = vi.fn();
        const applyJoin = createNamedSeatLobbyReadyApplyJoin({
            colors: COLORS,
            activateGameFromLobby: activate
        });
        const game = {
            players: [
                { slotIndex: 0, name: 'Host', role: 'guesser' },
                { slotIndex: 1, name: '', role: 'master' },
                { slotIndex: 2, name: 'Peer', role: 'guesser' },
                { slotIndex: 3, name: 'Computer', isAI: true }
            ],
            rematchArrivedSlots: [0],
            pendingConfiguration: { playerSlots: [{ slotIndex: 1, type: 'Open', reservedFor: 'Gone' }] }
        };
        expect(applyJoin(game, 'New', 1)).toMatchObject({ name: 'New', role: 'master' });
        expect(game.rematchArrivedSlots).toEqual([0, 1]);
        expect(game.pendingConfiguration.playerSlots).toEqual([{ slotIndex: 1, type: 'Set', name: 'New' }]);
        expect(activate).not.toHaveBeenCalled();
        game.rematchArrivedSlots.push(2);
        expect(isNamedSeatRosterReady(game)).toBe(true);
        game.players[1].name = '';
        expect(isNamedSeatRosterReady(game)).toBe(false);
    });

    it('starts when the replacement is the last confirmed human, ignoring AI seats', () => {
        const activate = vi.fn();
        const applyJoin = createNamedSeatLobbyReadyApplyJoin({ colors: COLORS, activateGameFromLobby: activate });
        const game = {
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Computer', isAI: true },
                { slotIndex: 2, name: '' }
            ],
            rematchArrivedSlots: [0]
        };
        applyJoin(game, 'Peer', 2);
        expect(activate).toHaveBeenCalledOnce();
    });

    it('applyJoin skips activate when lobby is not ready', () => {
        const activate = vi.fn();
        const applyJoin = createNamedSeatLobbyReadyApplyJoin({
            colors: COLORS,
            isLobbyReadyToStart: () => false,
            activateGameFromLobby: activate
        });
        applyJoin(
            {
                players: [
                    { slotIndex: 0, name: 'Host', color: '#a', isAI: false },
                    { slotIndex: 1, name: '', color: '#b', isAI: false }
                ]
            },
            'Joiner',
            1
        );
        expect(activate).not.toHaveBeenCalled();
    });
});
