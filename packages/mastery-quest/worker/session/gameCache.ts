import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import type { MqWorkerEnv } from '../env';
import { loadGame } from '../persistence/saveGame';
import { preferRicherMq } from '../persistence/mqMerge';
import { mqWarn } from '../mqLog';

export class SessionGameCache {
    private cache = new Map<string, MasteryQuestGameRecord>();

    constructor(private env: MqWorkerEnv) {}

    rememberGame(game: MasteryQuestGameRecord): void {
        const cached = this.cache.get(game.gameId);
        if (cached) {
            game.mq = preferRicherMq(game.mq, cached.mq);
        }
        this.cache.set(game.gameId, game);
    }

    getCached(gameId: string): MasteryQuestGameRecord | undefined {
        return this.cache.get(gameId);
    }

    async loadGameForSession(gameId: string): Promise<MasteryQuestGameRecord | null> {
        const cached = this.cache.get(gameId);
        if (cached) return cached;
        const game = await loadGame(this.env, gameId);
        if (game) this.cache.set(gameId, game);
        else mqWarn(gameId, 'session_game_not_found');
        return game;
    }

    /**
     * Apply a Pages notify snapshot without wiping in-DO openings that already ran.
     * Returns the record that should be broadcast to clients.
     */
    persistNotifiedGameState(game: MasteryQuestGameRecord): MasteryQuestGameRecord {
        const cached = this.cache.get(game.gameId);
        if (!cached) {
            this.cache.set(game.gameId, game);
            return game;
        }
        const mq = preferRicherMq(cached.mq, game.mq);
        const merged: MasteryQuestGameRecord = {
            ...game,
            mq,
            slotClaims: { ...game.slotClaims, ...cached.slotClaims },
            connectedSlots: { ...game.connectedSlots, ...cached.connectedSlots },
            lastUpdateAt: Math.max(cached.lastUpdateAt ?? 0, game.lastUpdateAt ?? 0) || game.lastUpdateAt
        };
        this.cache.set(game.gameId, merged);
        return merged;
    }
}
