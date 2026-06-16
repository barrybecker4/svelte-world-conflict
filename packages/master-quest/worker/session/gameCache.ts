import type { MasterQuestGameRecord } from '@master-quest/game-core/types';
import type { MqWorkerEnv } from '../env';
import { loadGame } from '../persistence/saveGame';
import { mqWarn } from '../mqLog';

export class SessionGameCache {
    private cache = new Map<string, MasterQuestGameRecord>();

    constructor(private env: MqWorkerEnv) {}

    rememberGame(game: MasterQuestGameRecord): void {
        this.cache.set(game.gameId, game);
    }

    async loadGameForSession(gameId: string): Promise<MasterQuestGameRecord | null> {
        const cached = this.cache.get(gameId);
        if (cached) return cached;
        const game = await loadGame(this.env, gameId);
        if (game) this.cache.set(gameId, game);
        else mqWarn(gameId, 'session_game_not_found');
        return game;
    }

    async persistNotifiedGameState(game: MasterQuestGameRecord): Promise<void> {
        this.cache.set(game.gameId, game);
    }
}
