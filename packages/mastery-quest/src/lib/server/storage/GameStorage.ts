import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import { recordMasteryQuestStatsAfterSave } from './GameStatsService';

const GAME_PREFIX = 'mq_game:';
const OPEN_GAMES_KEY = 'mq_open_games';

function gameKey(gameId: string): string {
    return `${GAME_PREFIX}${gameId}`;
}

function kv(platform: App.Platform | undefined): KVNamespace | undefined {
    return platform?.env?.MQ_KV as KVNamespace | undefined;
}

export async function loadGame(
    gameId: string,
    platform: App.Platform | undefined
): Promise<MasteryQuestGameRecord | null> {
    const store = kv(platform);
    if (!store) return null;
    const raw = await store.get(gameKey(gameId));
    if (!raw) return null;
    return JSON.parse(raw) as MasteryQuestGameRecord;
}

export async function saveGame(game: MasteryQuestGameRecord, platform: App.Platform | undefined): Promise<void> {
    const store = kv(platform);
    if (!store) return;
    const previous = await loadGame(game.gameId, platform);
    const ttl = game.status === 'ACTIVE' || game.status === 'PENDING' ? 60 * 60 * 24 : 60 * 60;
    await store.put(gameKey(game.gameId), JSON.stringify(game), { expirationTtl: ttl });
    await updateOpenGames(game, store);
    await recordMasteryQuestStatsAfterSave(store, game, previous?.status);
}

async function updateOpenGames(game: MasteryQuestGameRecord, store: KVNamespace): Promise<void> {
    try {
        const raw = await store.get(OPEN_GAMES_KEY);
        const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
        const isOpen = game.status === 'PENDING';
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

export async function loadOpenGames(platform: App.Platform | undefined): Promise<MasteryQuestGameRecord[]> {
    const store = kv(platform);
    if (!store) return [];
    const raw = await store.get(OPEN_GAMES_KEY);
    if (!raw) return [];
    const ids = JSON.parse(raw) as string[];
    const games: MasteryQuestGameRecord[] = [];
    for (const id of ids) {
        const g = await loadGame(id, platform);
        if (g && g.status === 'PENDING') games.push(g);
    }
    return games;
}
