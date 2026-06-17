import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import type { MqWorkerEnv } from '../env';
import { loadGame } from '../persistence/saveGame';
import { mqWarn } from '../mqLog';

export class SessionGameCache {
    private cache = new Map<string, MasteryQuestGameRecord>();

    constructor(private env: MqWorkerEnv) {}

    rememberGame(game: MasteryQuestGameRecord): void {
        this.cache.set(game.gameId, game);
    }

    async loadGameForSession(gameId: string): Promise<MasteryQuestGameRecord | null> {
        const cached = this.cache.get(gameId);
        if (cached) return cached;
        const game = await loadGame(this.env, gameId);
        if (game) this.cache.set(gameId, game);
        else mqWarn(gameId, 'session_game_not_found');
        return game;
    }

    async persistNotifiedGameState(game: MasteryQuestGameRecord): Promise<void> {
        this.cache.set(game.gameId, game);
    }
}
