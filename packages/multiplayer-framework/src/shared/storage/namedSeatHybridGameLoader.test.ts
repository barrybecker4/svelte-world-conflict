import { describe, expect, it, vi } from 'vitest';
import {
    createNamedSeatHybridGameLoader,
    mergeNamedSeatKvAndRemote,
    pickNewerPending,
    resolveNamedSeatLobbyGame,
    type NamedSeatHybridGameRecord
} from './namedSeatHybridGameLoader';

type TestGame = NamedSeatHybridGameRecord & { label?: string };

function game(
    status: TestGame['status'],
    lastUpdateAt: number,
    gameId = 'g1'
): TestGame {
    return { gameId, status, lastUpdateAt };
}

describe('mergeNamedSeatKvAndRemote', () => {
    it('prefers KV COMPLETED over stale DO ACTIVE', () => {
        const kv = game('COMPLETED', 100);
        const remote = game('ACTIVE', 50);
        expect(mergeNamedSeatKvAndRemote(kv, remote)).toBe(kv);
    });

    it('prefers a retained DO COMPLETED that is at least as new as a stale KV COMPLETED', () => {
        const kv = game('COMPLETED', 100);
        const newer = game('COMPLETED', 200);
        const tied = game('COMPLETED', 100);
        expect(mergeNamedSeatKvAndRemote(kv, newer)).toBe(newer);
        expect(mergeNamedSeatKvAndRemote(kv, tied)).toBe(tied);
        expect(mergeNamedSeatKvAndRemote(newer, kv)).toBe(newer);
    });

    it('prefers DO ACTIVE over stale KV PENDING', () => {
        const kv = game('PENDING', 10);
        const remote = game('ACTIVE', 100);
        expect(mergeNamedSeatKvAndRemote(kv, remote)).toBe(remote);
    });

    it('prefers DO ACTIVE over KV ACTIVE with newer KV timestamp', () => {
        const kv = game('ACTIVE', 200);
        const remote = game('ACTIVE', 100);
        expect(mergeNamedSeatKvAndRemote(kv, remote)).toBe(remote);
    });

    it('prefers KV ACTIVE when DO is absent', () => {
        const kv = game('ACTIVE', 100);
        expect(mergeNamedSeatKvAndRemote(kv, null)).toBe(kv);
    });

    it('prefers KV PENDING over stale DO PENDING', () => {
        const kv = game('PENDING', 100);
        kv.label = 'joiner';
        const remote = game('PENDING', 10);
        expect(mergeNamedSeatKvAndRemote(kv, remote)).toBe(kv);
    });

    it('prefers newer DO PENDING over stale KV PENDING', () => {
        const kv = game('PENDING', 10);
        const remote = game('PENDING', 100);
        remote.label = 'joiner';
        expect(mergeNamedSeatKvAndRemote(kv, remote)).toBe(remote);
    });

    it('prefers DO PENDING on equal lastUpdateAt', () => {
        const kv = game('PENDING', 50);
        kv.label = 'kv';
        const remote = game('PENDING', 50);
        remote.label = 'do';
        expect(mergeNamedSeatKvAndRemote(kv, remote)).toBe(remote);
    });

    it('prefers KV PENDING when newer DO PENDING has no players roster', () => {
        const kv = game('PENDING', 10) as TestGame & { players: { slotIndex: number; name: string }[] };
        kv.players = [{ slotIndex: 0, name: 'Host' }];
        const remote = game('PENDING', 100);
        expect(mergeNamedSeatKvAndRemote(kv, remote)).toBe(kv);
    });

    it('falls back to DO when KV is missing', () => {
        const remote = game('ACTIVE', 100);
        expect(mergeNamedSeatKvAndRemote(null, remote)).toBe(remote);
    });
});

describe('pickNewerPending', () => {
    it('keeps rostered PENDING when the newer copy lacks players', () => {
        const kv = game('PENDING', 10) as TestGame & { players: { slotIndex: number }[] };
        kv.players = [{ slotIndex: 0 }];
        const remote = game('PENDING', 99);
        expect(pickNewerPending(kv, remote)).toBe(kv);
    });

    it('still prefers newer PENDING when both have players', () => {
        const kv = game('PENDING', 10) as TestGame & { players: { slotIndex: number }[] };
        kv.players = [{ slotIndex: 0 }];
        const remote = game('PENDING', 99) as TestGame & { players: { slotIndex: number }[] };
        remote.players = [{ slotIndex: 0 }, { slotIndex: 1 }];
        expect(pickNewerPending(kv, remote)).toBe(remote);
    });
});

describe('resolveNamedSeatLobbyGame', () => {
    it('returns newer DO ACTIVE over KV PENDING', () => {
        const kv = game('PENDING', 10);
        const remote = game('ACTIVE', 100);
        expect(resolveNamedSeatLobbyGame(kv, remote)).toBe(remote);
    });

    it('keeps KV PENDING when DO ACTIVE is older', () => {
        const kv = game('PENDING', 100);
        const remote = game('ACTIVE', 10);
        expect(resolveNamedSeatLobbyGame(kv, remote)).toBe(kv);
    });

    it('returns newer DO PENDING over stale KV PENDING', () => {
        const kv = game('PENDING', 10);
        const remote = game('PENDING', 100);
        expect(resolveNamedSeatLobbyGame(kv, remote)).toBe(remote);
    });
});

describe('createNamedSeatHybridGameLoader', () => {
    it('fetchGame merges via loadKv and loadRemote', async () => {
        const loadKv = vi.fn(async () => game('PENDING', 10));
        const loadRemote = vi.fn(async () => game('ACTIVE', 100));
        const loader = createNamedSeatHybridGameLoader({ loadKv, loadRemote });

        const result = await loader.fetchGame('g1');
        expect(result?.status).toBe('ACTIVE');
        expect(loadKv).toHaveBeenCalledWith('g1');
        expect(loadRemote).toHaveBeenCalledWith('g1');
    });

    it('loadLobbyGame uses fallback when KV is missing', async () => {
        const loader = createNamedSeatHybridGameLoader({
            loadKv: vi.fn(async () => null),
            loadRemote: vi.fn(async () => null)
        });
        const fallback = vi.fn(async () => game('ACTIVE', 1));

        const result = await loader.loadLobbyGame('g1', fallback);
        expect(result?.status).toBe('ACTIVE');
        expect(fallback).toHaveBeenCalledOnce();
    });

    it('loadLobbyGame resolves PENDING KV against DO ACTIVE', async () => {
        const loader = createNamedSeatHybridGameLoader({
            loadKv: vi.fn(async () => game('PENDING', 10)),
            loadRemote: vi.fn(async () => game('ACTIVE', 100))
        });

        const result = await loader.loadLobbyGame('g1', async () => null);
        expect(result?.status).toBe('ACTIVE');
    });

    it('swallows remote load failures for fetchGame', async () => {
        const onRemoteLoadFailed = vi.fn();
        const loader = createNamedSeatHybridGameLoader({
            loadKv: vi.fn(async () => game('PENDING', 10)),
            loadRemote: vi.fn(async () => {
                throw new Error('boom');
            }),
            onRemoteLoadFailed
        });

        const result = await loader.fetchGame('g1');
        expect(result?.status).toBe('PENDING');
        expect(onRemoteLoadFailed).toHaveBeenCalledOnce();
    });
});
