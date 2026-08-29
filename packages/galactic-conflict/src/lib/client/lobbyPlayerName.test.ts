import { describe, expect, it } from 'vitest';
import { isGenericPlayerLabel, resolveLobbyPlayerName, withCreatorPlayerName } from './lobbyPlayerName';

describe('isGenericPlayerLabel', () => {
    it('treats empty and Player N as generic', () => {
        expect(isGenericPlayerLabel('')).toBe(true);
        expect(isGenericPlayerLabel('Player 1')).toBe(true);
        expect(isGenericPlayerLabel('player 2')).toBe(true);
        expect(isGenericPlayerLabel('BarryB')).toBe(false);
    });
});

describe('resolveLobbyPlayerName', () => {
    it('prefers platform display name over stored local name when signed in', () => {
        expect(resolveLobbyPlayerName('Local Hero', 'Platform Name')).toEqual({
            playerName: 'Platform Name',
            nameConfirmed: true,
            prefilledFromPlatform: true
        });
    });

    it('prefills from platform when local name is empty', () => {
        expect(resolveLobbyPlayerName(null, ' Admiral Vega ')).toEqual({
            playerName: 'Admiral Vega',
            nameConfirmed: true,
            prefilledFromPlatform: true
        });
    });

    it('prefills from platform when local name is a generic Player N label', () => {
        expect(resolveLobbyPlayerName('Player 1', 'BarryB')).toEqual({
            playerName: 'BarryB',
            nameConfirmed: true,
            prefilledFromPlatform: true
        });
    });

    it('uses stored name for guests when platform is absent', () => {
        expect(resolveLobbyPlayerName('bgb', null)).toEqual({
            playerName: 'bgb',
            nameConfirmed: true,
            prefilledFromPlatform: false
        });
    });

    it('leaves name gate open for guests', () => {
        expect(resolveLobbyPlayerName('', null)).toEqual({
            playerName: '',
            nameConfirmed: false,
            prefilledFromPlatform: false
        });
    });
});

describe('withCreatorPlayerName', () => {
    it('updates slot 0 Set name', () => {
        const slots = [
            { slotIndex: 0, type: 'Set', name: 'Player 1' },
            { slotIndex: 1, type: 'AI', name: 'Nebula' }
        ];
        expect(withCreatorPlayerName(slots, 'BarryB')[0].name).toBe('BarryB');
        expect(withCreatorPlayerName(slots, 'BarryB')[1].name).toBe('Nebula');
    });
});
