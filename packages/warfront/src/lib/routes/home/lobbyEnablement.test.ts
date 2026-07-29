import { describe, expect, it } from 'vitest';
import { shouldEnableLobbyWs } from './lobbyEnablement';

describe('shouldEnableLobbyWs', () => {
    it('enables on home or lobby when named and manager exists', () => {
        expect(shouldEnableLobbyWs('home', false, true)).toBe(true);
        expect(shouldEnableLobbyWs('lobby', false, true)).toBe(true);
    });

    it('disables while name input is shown', () => {
        expect(shouldEnableLobbyWs('lobby', true, true)).toBe(false);
    });

    it('disables without a manager', () => {
        expect(shouldEnableLobbyWs('lobby', false, false)).toBe(false);
    });

    it('disables on configure view', () => {
        expect(shouldEnableLobbyWs('configure', false, true)).toBe(false);
    });
});
