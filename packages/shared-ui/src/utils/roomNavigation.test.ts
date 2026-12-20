import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRoomInviteUrl } from './inviteLink';
import { playPath, rerouteRoom } from './playPath';
import { findRoom, loadRoomEntry } from './roomNavigation';

function route(path: string) {
    return { url: new URL(path, 'https://example.org') };
}

afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
});

describe('play URLs', () => {
    it('keeps independent, stable room and rematch references across reloads', async () => {
        const first = playPath('sn-original');
        const rematch = playPath('sn-rematch');
        expect(first).toMatch(/^\/play\/[a-f0-9]{12}$/);
        expect(first).not.toBe(rematch);
        vi.resetModules();
        const fresh = await import('./playPath');
        expect(fresh.playPath('sn-original')).toBe(first);
        expect(fresh.rerouteRoom(route(first))).toBe('/game/sn-original');
        expect(fresh.rerouteRoom(route(rematch))).toBe('/game/sn-rematch');
        expect(fresh.rerouteRoom(route('/api/game/sn-original'))).toBeUndefined();
    });

    it('uses the client-only entry route during SSR and never falls back to a public ID', () => {
        vi.stubGlobal('window', undefined);
        expect(rerouteRoom(route('/play/abc'))).toBe('/join/abc');
        expect(() => playPath('sn-original')).toThrow(/storage/);
        expect(buildRoomInviteUrl('ab23')).toBe('/join/AB23');
    });

    it('does not navigate or leak the ID if site storage is blocked', async () => {
        const assign = vi.fn();
        vi.stubGlobal('window', {
            location: { assign },
            get sessionStorage() {
                throw new DOMException('Access denied', 'SecurityError');
            }
        });
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ gameId: 'sn-original' })));
        await expect(findRoom('ABCD')).rejects.toThrow(/Allow site storage/);
        expect(assign).not.toHaveBeenCalled();
        expect(rerouteRoom(route('/play/abc'))).toBe('/join/abc');
    });

    it('explains a missing tab reference without treating it as an invite code', async () => {
        const fetch = vi.fn();
        const entry = { ...route('/play/ABCD'), params: { code: 'ABCD' }, fetch };
        expect(rerouteRoom(entry)).toBe('/join/ABCD');
        const result = await loadRoomEntry(entry, () => {
            throw new Error('Unexpected redirect');
        });
        expect(result.message).toContain('another tab');
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe('invitations', () => {
    it('builds absolute, normalized links', () => {
        expect(buildRoomInviteUrl(' ab23 ')).toBe(`${window.location.origin}/join/AB23`);
        expect(buildRoomInviteUrl('ab23', 'https://example.org/')).toBe('https://example.org/join/AB23');
    });

    it.each(['', 'ABCD1', 'AB01', 'AB-O', 'https://example.org/join/ABCD'])(
        'rejects the whole input: %s',
        async code => {
            const fetch = vi.fn();
            vi.stubGlobal('fetch', fetch);
            await expect(findRoom(code)).rejects.toThrow(/four-character/);
            expect(() => buildRoomInviteUrl(code)).toThrow(/four-character/);
            expect(fetch).not.toHaveBeenCalled();
        }
    );

    it('looks up a code once and navigates without claiming a seat', async () => {
        const assign = vi.fn();
        const fetch = vi.fn().mockResolvedValue(Response.json({ gameId: 'qd-test' }));
        vi.stubGlobal('window', { sessionStorage, location: { assign } });
        vi.stubGlobal('fetch', fetch);
        await findRoom(' abc2 ');
        expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/games/code/ABC2', { cache: 'no-store' });
        expect(assign).toHaveBeenCalledWith(playPath('qd-test'));
    });

    it('surfaces unavailable rooms, network errors and malformed responses', async () => {
        const fetch = vi
            .fn()
            .mockResolvedValueOnce(Response.json({ error: 'Room already started' }, { status: 409 }))
            .mockRejectedValueOnce(new TypeError('Failed to fetch'))
            .mockResolvedValueOnce(new Response('not JSON'));
        vi.stubGlobal('fetch', fetch);
        await expect(findRoom('ABCD')).rejects.toThrow('Room already started');
        await expect(findRoom('ABCD')).rejects.toThrow(/connection/);
        await expect(findRoom('ABCD')).rejects.toThrow(/connection/);
        expect(sessionStorage.length).toBe(0);
    });

    it('redirects new and legacy links to the same play page while preserving spectator mode', async () => {
        const fetch = vi.fn().mockResolvedValue(Response.json({ gameId: 'its-old' }));
        const redirect = vi.fn((): never => {
            throw new Error('redirect');
        });
        for (const path of ['/join/ABCD', '/game/its-old']) {
            const entry = {
                ...route(`${path}?spectate=1&gameId=its-old`),
                params: { code: path.split('/')[2] },
                fetch
            };
            expect(rerouteRoom(entry) ?? path).toBe(`/join/${entry.params.code}`);
            await expect(loadRoomEntry(entry, redirect)).rejects.toThrow('redirect');
            expect(redirect).toHaveBeenLastCalledWith(307, `${playPath('its-old')}?spectate=1`);
        }
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});
