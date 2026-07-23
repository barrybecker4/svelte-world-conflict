import { describe, expect, it, vi } from 'vitest';
import { createNamedSeatPartyRouteKit } from './namedSeatPartyRouteKit';

describe('createNamedSeatPartyRouteKit', () => {
    const baseOpts = {
        createStorage: () => ({
            loadLobbyGame: vi.fn(),
            loadGame: vi.fn(),
            saveGame: vi.fn()
        }),
        applyJoin: vi.fn(),
        redactForResponse: (game: { status: string }) => game,
        notifyRosterChange: vi.fn(async () => {}),
        playerColors: ['#a', '#b']
    };

    it('returns join and playerEvent by default', () => {
        const kit = createNamedSeatPartyRouteKit(baseOpts);
        expect(typeof kit.join).toBe('function');
        expect(typeof kit.playerEvent).toBe('function');
    });

    it('omits playerEvent when includePlayerEvent is false', () => {
        const kit = createNamedSeatPartyRouteKit({
            ...baseOpts,
            includePlayerEvent: false
        });
        expect(typeof kit.join).toBe('function');
        expect(kit.playerEvent).toBeUndefined();
    });

    it('requires playerColors when playerEvent is included', () => {
        expect(() =>
            createNamedSeatPartyRouteKit({
                ...baseOpts,
                playerColors: undefined
            })
        ).toThrow(/playerColors/);
    });
});
