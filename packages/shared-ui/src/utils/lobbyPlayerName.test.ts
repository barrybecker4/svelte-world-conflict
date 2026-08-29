import { describe, expect, it } from 'vitest';
import {
    isGenericPlayerLabel,
    resolveLobbyPlayerName,
    withCreatorPlayerName
} from './lobbyPlayerName';

describe('lobbyPlayerName', () => {
    it('detects generic Player N labels', () => {
        expect(isGenericPlayerLabel('Player 1')).toBe(true);
        expect(isGenericPlayerLabel('player 12')).toBe(true);
        expect(isGenericPlayerLabel('Barry')).toBe(false);
        expect(isGenericPlayerLabel('')).toBe(true);
    });

    it('prefers platform display name over stored local names when signed in', () => {
        const resolved = resolveLobbyPlayerName('bgb', 'BarryB');
        expect(resolved).toEqual({
            playerName: 'BarryB',
            nameConfirmed: true,
            prefilledFromPlatform: true
        });
    });

    it('uses stored name for guests when platform display name is absent', () => {
        expect(resolveLobbyPlayerName('bgb', null)).toEqual({
            playerName: 'bgb',
            nameConfirmed: true,
            prefilledFromPlatform: false
        });
    });

    it('uses platform display name when stored is empty or generic', () => {
        expect(resolveLobbyPlayerName('', 'Ada')).toEqual({
            playerName: 'Ada',
            nameConfirmed: true,
            prefilledFromPlatform: true
        });
        expect(resolveLobbyPlayerName('Player 1', 'Ada')).toEqual({
            playerName: 'Ada',
            nameConfirmed: true,
            prefilledFromPlatform: true
        });
    });

    it('withCreatorPlayerName updates slot 0 Set only', () => {
        const slots = [
            { slotIndex: 0, type: 'Set', name: 'Player 1' },
            { slotIndex: 1, type: 'AI', name: 'Bot' }
        ];
        expect(withCreatorPlayerName(slots, 'Ada')).toEqual([
            { slotIndex: 0, type: 'Set', name: 'Ada' },
            { slotIndex: 1, type: 'AI', name: 'Bot' }
        ]);
    });
});
