import type { GameRecord } from '@dnd/game-core/types';
import type { DndWorkerEnv } from '../env';
import { loadGame } from '../persistence/loadGame';
import { persistGameRecord } from '../persistence/saveGame';
import { pullGameFromPagesApp } from '../persistence/pagesGameSync';
import { preserveLobbySecrets } from '../persistence/preserveLobbySecrets';
import { dndLog, dndWarn } from '../dndLog';

export class SessionGameCache {
    constructor(
        private env: DndWorkerEnv,
        private cache: Map<string, GameRecord>
    ) {}

    rememberGame(game: GameRecord): void {
        this.cache.set(game.gameId, game);
    }

    async persistNotifiedGameState(game: GameRecord): Promise<void> {
        const existing = this.cache.get(game.gameId) ?? (await loadGame(this.env, game.gameId));
        const persisted = preserveLobbySecrets(game, existing);
        this.rememberGame(persisted);
        try {
            await persistGameRecord(this.env, persisted);
            dndLog(game.gameId, 'notify_persisted', { status: persisted.status });
        } catch (e) {
            dndWarn(game.gameId, 'notify_persist_failed', {
                error: e instanceof Error ? e.message : String(e)
            });
        }
    }

    async loadGameForSession(gameId: string): Promise<GameRecord | null> {
        const cached = this.cache.get(gameId);
        if (cached) return cached;
        let game = await loadGame(this.env, gameId);
        if (!game) {
            game = await pullGameFromPagesApp(this.env, gameId);
            if (game) {
                await persistGameRecord(this.env, game);
                dndLog(gameId, 'loadGame_pages_sync', { status: game.status });
            }
        }
        if (game) this.rememberGame(game);
        return game;
    }

    invalidateGame(gameId: string): void {
        this.cache.delete(gameId);
    }

    async bootstrapGameFromClient(game: GameRecord): Promise<void> {
        if (this.cache.has(game.gameId)) {
            return;
        }
        const existing = await loadGame(this.env, game.gameId);
        if (existing) {
            this.rememberGame(existing);
            return;
        }
        await this.persistNotifiedGameState(game);
        dndLog(game.gameId, 'bootstrap_from_client', { status: game.status });
    }

    async bootstrapGameFromPages(gameId: string): Promise<void> {
        if (this.cache.has(gameId)) return;
        const existing = await loadGame(this.env, gameId);
        if (existing) {
            this.rememberGame(existing);
            return;
        }
        const game = await pullGameFromPagesApp(this.env, gameId);
        if (!game) {
            dndWarn(gameId, 'bootstrap_pages_miss', {});
            return;
        }
        await this.persistNotifiedGameState(game);
        dndLog(gameId, 'bootstrap_from_pages', { status: game.status });
    }
}
