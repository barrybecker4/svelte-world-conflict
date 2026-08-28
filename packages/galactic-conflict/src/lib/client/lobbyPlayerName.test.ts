import { describe, expect, it } from 'vitest';
import { resolveLobbyPlayerName } from './lobbyPlayerName';

describe('resolveLobbyPlayerName', () => {
    it('prefers stored local name over platform display name', () => {
        expect(resolveLobbyPlayerName('Local Hero', 'Platform Name')).toEqual({
            playerName: 'Local Hero',
            nameConfirmed: true,
            prefilledFromPlatform: false
        });
    });

    it('prefills from platform when local name is empty', () => {
        expect(resolveLobbyPlayerName(null, ' Admiral Vega ')).toEqual({
            playerName: 'Admiral Vega',
            nameConfirmed: true,
            prefilledFromPlatform: true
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
