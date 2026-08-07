import type { MasteryQuestGameRecord, PlayerRole } from '@mastery-quest/game-core/types';
import {
    applyExpiration,
    isListedInPublicLobby,
    isPastGrace,
    stripInviteSecretsForStudent
} from '@mastery-quest/game-core/gameRecord';
import { recordMasteryQuestStatsAfterSave } from './GameStatsService';

const GAME_PREFIX = 'mq_game:';
const OPEN_GAMES_KEY = 'mq_open_games';
const INVITE_PREFIX = 'mq_invite:';
const HOST_GAMES_PREFIX = 'mq_host_games:';
const INDEX_CAP = 50;
const HOST_INDEX_TTL_SECONDS = 60 * 60 * 24 * 100;

function gameKey(gameId: string): string {
    return `${GAME_PREFIX}${gameId}`;
}

function inviteKey(token: string): string {
    return `${INVITE_PREFIX}${token}`;
}

function hostGamesKey(userId: string): string {
    return `${HOST_GAMES_PREFIX}${userId}`;
}

function kv(platform: App.Platform | undefined): KVNamespace | undefined {
    return platform?.env?.MQ_KV as KVNamespace | undefined;
}

function ttlSeconds(game: MasteryQuestGameRecord, now = Date.now()): number {
    if (game.status === 'COMPLETED') {
        const graceEnds = game.graceEndsAt ?? game.expiresAt + 7 * 24 * 60 * 60 * 1000;
        return Math.max(60, Math.ceil((graceEnds - now) / 1000) + 60);
    }
    return Math.max(60, Math.ceil((game.expiresAt - now) / 1000) + 7 * 24 * 60 * 60);
}

async function removeFromOpenGames(gameId: string, store: KVNamespace): Promise<void> {
    try {
        const raw = await store.get(OPEN_GAMES_KEY);
        const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
        const idx = list.indexOf(gameId);
        if (idx !== -1) {
            list.splice(idx, 1);
            await store.put(OPEN_GAMES_KEY, JSON.stringify(list.slice(0, INDEX_CAP)), {
                expirationTtl: 60 * 60 * 24
            });
        }
    } catch {
        // best-effort
    }
}

async function removeFromHostGames(
    gameId: string,
    hostUserId: string | undefined,
    store: KVNamespace
): Promise<void> {
    if (!hostUserId) return;
    try {
        const key = hostGamesKey(hostUserId);
        const raw = await store.get(key);
        const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
        const idx = list.indexOf(gameId);
        if (idx === -1) return;
        list.splice(idx, 1);
        await store.put(key, JSON.stringify(list.slice(0, INDEX_CAP)), {
            expirationTtl: HOST_INDEX_TTL_SECONDS
        });
    } catch {
        // best-effort
    }
}

async function updateHostGames(game: MasteryQuestGameRecord, store: KVNamespace): Promise<void> {
    if (!game.hostUserId) return;
    try {
        const key = hostGamesKey(game.hostUserId);
        const raw = await store.get(key);
        // Leave a missing index alone so loadHostGames can backfill legacy classrooms.
        if (!raw) return;
        const list: string[] = JSON.parse(raw) as string[];
        const idx = list.indexOf(game.gameId);
        if (idx === -1) {
            list.unshift(game.gameId);
        }
        await store.put(key, JSON.stringify(list.slice(0, INDEX_CAP)), {
            expirationTtl: HOST_INDEX_TTL_SECONDS
        });
    } catch {
        // best-effort
    }
}

async function purgeGameRecord(store: KVNamespace, game: MasteryQuestGameRecord): Promise<void> {
    await store.delete(gameKey(game.gameId));
    if (game.studentInviteToken) await store.delete(inviteKey(game.studentInviteToken));
    if (game.observerInviteToken) await store.delete(inviteKey(game.observerInviteToken));
    await removeFromOpenGames(game.gameId, store);
    await removeFromHostGames(game.gameId, game.hostUserId, store);
}

async function clearSharedState(gameId: string, platform: App.Platform | undefined): Promise<void> {
    const base = platform?.env?.MULTIPLAYER_WORKER_URL;
    if (!base) return;
    try {
        const res = await fetch(`${base}/state?gameId=${encodeURIComponent(gameId)}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(3000)
        });
        if (!res.ok && res.status !== 404) {
            console.warn(`[mq] shared state delete failed for ${gameId}: ${res.status}`);
        }
    } catch {
        // best-effort
    }
}

/** Host-initiated or grace-period purge: KV + indexes + best-effort shared DO. */
export async function deleteGame(
    gameId: string,
    platform: App.Platform | undefined
): Promise<boolean> {
    const store = kv(platform);
    if (!store) return false;
    const game = await loadGame(gameId, platform);
    if (!game) {
        // May already be gone from KV but still in shared DO
        await clearSharedState(gameId, platform);
        return false;
    }
    await purgeGameRecord(store, game);
    await clearSharedState(gameId, platform);
    return true;
}

export async function loadGame(
    gameId: string,
    platform: App.Platform | undefined
): Promise<MasteryQuestGameRecord | null> {
    const store = kv(platform);
    if (!store) return null;
    const raw = await store.get(gameKey(gameId));
    if (!raw) return null;
    let game = JSON.parse(raw) as MasteryQuestGameRecord;

    // Backfill fields for any pre-redesign records still in KV
    if (!game.visibility) game.visibility = 'private';
    if (!game.expiresAt) game.expiresAt = (game.createdAt ?? Date.now()) + 7 * 24 * 60 * 60 * 1000;
    if (!game.studentInviteToken) game.studentInviteToken = '';
    if (!game.observerInviteToken) game.observerInviteToken = '';

    const now = Date.now();
    if (game.status === 'COMPLETED' && isPastGrace(game, now)) {
        await purgeGameRecord(store, game);
        await clearSharedState(gameId, platform);
        return null;
    }

    if (applyExpiration(game, now)) {
        await saveGame(game, platform);
    }

    return game;
}

export async function saveGame(game: MasteryQuestGameRecord, platform: App.Platform | undefined): Promise<void> {
    const store = kv(platform);
    if (!store) return;
    const now = Date.now();
    applyExpiration(game, now);

    if (game.status === 'COMPLETED' && isPastGrace(game, now)) {
        await purgeGameRecord(store, game);
        await clearSharedState(game.gameId, platform);
        return;
    }

    const previous = await store.get(gameKey(game.gameId));
    const previousStatus = previous
        ? (JSON.parse(previous) as MasteryQuestGameRecord).status
        : undefined;

    await store.put(gameKey(game.gameId), JSON.stringify(game), { expirationTtl: ttlSeconds(game, now) });
    await indexInviteTokens(game, store);
    await updateOpenGames(game, store, now);
    await updateHostGames(game, store);
    await recordMasteryQuestStatsAfterSave(store, game, previousStatus);
}

async function indexInviteTokens(game: MasteryQuestGameRecord, store: KVNamespace): Promise<void> {
    const payload = (role: PlayerRole) =>
        JSON.stringify({ gameId: game.gameId, role } satisfies { gameId: string; role: PlayerRole });
    const ttl = ttlSeconds(game);
    if (game.studentInviteToken) {
        await store.put(inviteKey(game.studentInviteToken), payload('student'), { expirationTtl: ttl });
    }
    if (game.observerInviteToken) {
        await store.put(inviteKey(game.observerInviteToken), payload('observer'), { expirationTtl: ttl });
    }
}

async function updateOpenGames(game: MasteryQuestGameRecord, store: KVNamespace, now = Date.now()): Promise<void> {
    try {
        const raw = await store.get(OPEN_GAMES_KEY);
        const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
        const isOpen = isListedInPublicLobby(game, now);
        const idx = list.indexOf(game.gameId);
        if (isOpen && idx === -1) {
            list.unshift(game.gameId);
        } else if (!isOpen && idx !== -1) {
            list.splice(idx, 1);
        }
        await store.put(OPEN_GAMES_KEY, JSON.stringify(list.slice(0, INDEX_CAP)), {
            expirationTtl: 60 * 60 * 24
        });
    } catch {
        // best-effort
    }
}

export async function resolveInviteToken(
    token: string,
    platform: App.Platform | undefined
): Promise<{ gameId: string; role: PlayerRole } | null> {
    const store = kv(platform);
    if (!store || !token) return null;
    const raw = await store.get(inviteKey(token));
    if (!raw) return null;
    try {
        return JSON.parse(raw) as { gameId: string; role: PlayerRole };
    } catch {
        return null;
    }
}

export async function loadOpenGames(platform: App.Platform | undefined): Promise<MasteryQuestGameRecord[]> {
    const store = kv(platform);
    if (!store) return [];
    const raw = await store.get(OPEN_GAMES_KEY);
    if (!raw) return [];
    const ids = JSON.parse(raw) as string[];
    const games: MasteryQuestGameRecord[] = [];
    const now = Date.now();
    for (const id of ids) {
        const g = await loadGame(id, platform);
        if (g && isListedInPublicLobby(g, now)) {
            // Lobby clients get claim-safe records without invite secrets
            games.push(stripInviteSecretsForStudent(g));
        }
    }
    return games;
}

async function backfillHostGamesIndex(
    userId: string,
    store: KVNamespace,
    platform: App.Platform | undefined
): Promise<string[]> {
    const ids: string[] = [];
    let cursor: string | undefined;
    do {
        const page = await store.list({ prefix: GAME_PREFIX, cursor, limit: 100 });
        for (const entry of page.keys) {
            const gameId = entry.name.slice(GAME_PREFIX.length);
            if (!gameId) continue;
            const g = await loadGame(gameId, platform);
            if (g?.hostUserId === userId) {
                ids.push(gameId);
            }
        }
        cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);

    await store.put(hostGamesKey(userId), JSON.stringify(ids.slice(0, INDEX_CAP)), {
        expirationTtl: HOST_INDEX_TTL_SECONDS
    });
    return ids.slice(0, INDEX_CAP);
}

export async function loadHostGames(
    userId: string,
    platform: App.Platform | undefined
): Promise<MasteryQuestGameRecord[]> {
    const store = kv(platform);
    if (!store || !userId) return [];

    const raw = await store.get(hostGamesKey(userId));
    // Missing key → one-time KV scan for classrooms created before host indexing.
    // Empty array means the host currently has no classrooms; do not re-scan.
    const ids = raw ? (JSON.parse(raw) as string[]) : await backfillHostGamesIndex(userId, store, platform);

    const games: MasteryQuestGameRecord[] = [];
    const kept: string[] = [];
    for (const id of ids) {
        const g = await loadGame(id, platform);
        if (g && g.hostUserId === userId) {
            games.push(g);
            kept.push(id);
        }
    }

    if (kept.length !== ids.length) {
        await store.put(hostGamesKey(userId), JSON.stringify(kept.slice(0, INDEX_CAP)), {
            expirationTtl: HOST_INDEX_TTL_SECONDS
        });
    }

    return games;
}
