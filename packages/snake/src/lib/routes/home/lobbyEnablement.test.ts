import { describe, expect, it } from 'vitest';
import { shouldEnableLobbyWs } from './lobbyEnablement';

describe('shouldEnableLobbyWs', () => {
    it('enables on home/lobby when named and manager exists', () => {
        expect(shouldEnableLobbyWs('home', false, true)).toBe(true);
        expect(shouldEnableLobbyWs('lobby', false, true)).toBe(true);
    });

    it('disables while entering name, configuring, or without manager', () => {
        expect(shouldEnableLobbyWs('home', true, true)).toBe(false);
        expect(shouldEnableLobbyWs('configure', false, true)).toBe(false);
        expect(shouldEnableLobbyWs('lobby', false, false)).toBe(false);
    });
});
