import { describe, expect, it } from 'vitest';
import { lobbyCreatorName } from './creatorName';

describe('lobbyCreatorName', () => {
    it('prefers the host when they are a named human', () => {
        const name = lobbyCreatorName(
            [
                { slotIndex: 0, name: 'Host', color: '#fff', isAI: false },
                { slotIndex: 1, name: 'Guest', color: '#000', isAI: false }
            ],
            0
        );
        expect(name).toBe('Host');
    });

    it('falls back to the first named human when the host is AI', () => {
        const name = lobbyCreatorName(
            [
                { slotIndex: 0, name: 'Bot', color: '#fff', isAI: true },
                { slotIndex: 1, name: 'Human', color: '#000', isAI: false }
            ],
            0
        );
        expect(name).toBe('Human');
    });
});
