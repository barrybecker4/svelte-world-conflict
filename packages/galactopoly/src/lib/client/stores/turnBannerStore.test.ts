import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import type { TokenType } from '#lib/game/entities/gameTypes.js';
import {
    configureTurnBanners,
    clearOtherPlayerTurnBannerTracking,
    showOtherPlayerTurnBanner,
    completeOtherPlayerTurnBanner,
    otherPlayerTurnBanner,
    getLastOtherPlayerBannerSlot,
    resetTurnBannerStoreForTests
} from './turnBannerStore';

const players = [
    { name: 'Alice', slotIndex: 0, color: '#f00', token: 'rocket' as TokenType },
    { name: 'Bob', slotIndex: 1, color: '#0f0', token: 'astronaut' as TokenType },
    { name: 'Carol', slotIndex: 2, color: '#00f', token: 'alien' as TokenType }
];

describe('turnBannerStore', () => {
    beforeEach(() => {
        resetTurnBannerStoreForTests();
        configureTurnBanners({
            getPlayerBySlot: slot => players.find(p => p.slotIndex === slot) ?? null,
            getLocalPlayerSlot: () => 0
        });
    });

    afterEach(() => {
        resetTurnBannerStoreForTests();
    });

    it('shows banner for another player and resolves on complete', async () => {
        const done = vi.fn();
        const promise = showOtherPlayerTurnBanner(1).then(done);

        expect(get(otherPlayerTurnBanner)?.name).toBe('Bob');
        expect(getLastOtherPlayerBannerSlot()).toBe(1);

        completeOtherPlayerTurnBanner();
        await promise;

        expect(done).toHaveBeenCalled();
        expect(get(otherPlayerTurnBanner)).toBeNull();
    });

    it('skips banner for the local player', async () => {
        await showOtherPlayerTurnBanner(0);
        expect(get(otherPlayerTurnBanner)).toBeNull();
        expect(getLastOtherPlayerBannerSlot()).toBeNull();
    });

    it('dedupes consecutive banners for the same player', async () => {
        const first = showOtherPlayerTurnBanner(1);
        expect(get(otherPlayerTurnBanner)?.slotIndex).toBe(1);
        completeOtherPlayerTurnBanner();
        await first;

        await showOtherPlayerTurnBanner(1);
        expect(get(otherPlayerTurnBanner)).toBeNull();
    });

    it('shows again for a different player after dedupe', async () => {
        const first = showOtherPlayerTurnBanner(1);
        completeOtherPlayerTurnBanner();
        await first;

        const second = showOtherPlayerTurnBanner(2);
        expect(get(otherPlayerTurnBanner)?.name).toBe('Carol');
        completeOtherPlayerTurnBanner();
        await second;
    });

    it('clearOtherPlayerTurnBannerTracking only resets dedupe and does not abort waiters', async () => {
        const done = vi.fn();
        const promise = showOtherPlayerTurnBanner(1).then(done);
        expect(get(otherPlayerTurnBanner)?.name).toBe('Bob');

        clearOtherPlayerTurnBannerTracking();
        expect(getLastOtherPlayerBannerSlot()).toBeNull();
        // Banner UI + waiter must survive — clearing used to drop resolve and hang the move queue
        expect(get(otherPlayerTurnBanner)?.name).toBe('Bob');
        expect(done).not.toHaveBeenCalled();

        completeOtherPlayerTurnBanner();
        await promise;
        expect(done).toHaveBeenCalled();
    });
});
