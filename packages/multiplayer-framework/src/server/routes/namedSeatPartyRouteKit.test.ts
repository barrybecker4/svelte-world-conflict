import { describe, expect, it, vi } from 'vitest';
import { createNamedSeatPartyRouteKit } from './namedSeatPartyRouteKit';

describe('createNamedSeatPartyRouteKit', () => {
    const baseOpts = {
        createStorage: () => ({
            loadLobbyGame: vi.fn(),
            loadGame: vi.fn(),
            saveGame: vi.fn(),
            deleteGame: vi.fn()
        }),
        applyJoin: vi.fn(),
        redactForResponse: (game: { status: string }) => game,
        notifyRosterChange: vi.fn(async () => {}),
        notifyClosed: vi.fn(async () => {})
    };

    it('returns join, leave and playerEvent by default', () => {
        const kit = createNamedSeatPartyRouteKit(baseOpts);
        expect(typeof kit.join).toBe('function');
        expect(typeof kit.leave).toBe('function');
        expect(typeof kit.playerEvent).toBe('function');
    });

    it('omits playerEvent when includePlayerEvent is false', () => {
        const kit = createNamedSeatPartyRouteKit({
            ...baseOpts,
            includePlayerEvent: false
        });
        expect(typeof kit.join).toBe('function');
        expect(typeof kit.leave).toBe('function');
        expect(kit.playerEvent).toBeUndefined();
    });
});
