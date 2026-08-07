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

function gameKey(gameId: string): string {
    return `${GAME_PREFIX}${gameId}`;
}

function inviteKey(token: string): string {
    return `${INVITE_PREFIX}${token}`;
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

async function deleteGame(store: KVNamespace, game: MasteryQuestGameRecord): Promise<void> {
    await store.delete(gameKey(game.gameId));
    if (game.studentInviteToken) await store.delete(inviteKey(game.studentInviteToken));
    if (game.observerInviteToken) await store.delete(inviteKey(game.observerInviteToken));
    await removeFromOpenGames(game.gameId, store);
}

async function removeFromOpenGames(gameId: string, store: KVNamespace): Promise<void> {
    try {
        const raw = await store.get(OPEN_GAMES_KEY);
        const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
        const idx = list.indexOf(gameId);
        if (idx !== -1) {
            list.splice(idx, 1);
            await store.put(OPEN_GAMES_KEY, JSON.stringify(list.slice(0, 50)), {
                expirationTtl: 60 * 60 * 24
            });
        }
    } catch {
        // best-effort
    }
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
        await deleteGame(store, game);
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
        await deleteGame(store, game);
        return;
    }

    const previous = await store.get(gameKey(game.gameId));
    const previousStatus = previous
        ? (JSON.parse(previous) as MasteryQuestGameRecord).status
        : undefined;

    await store.put(gameKey(game.gameId), JSON.stringify(game), { expirationTtl: ttlSeconds(game, now) });
    await indexInviteTokens(game, store);
    await updateOpenGames(game, store, now);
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
        await store.put(OPEN_GAMES_KEY, JSON.stringify(list.slice(0, 50)), {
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
