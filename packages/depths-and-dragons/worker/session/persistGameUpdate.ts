import type { GameRecord } from '@dnd/game-core/types';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { saveGameWithRetry } from '../persistence/saveGame';
import { notifyMultiplayerGameUpdate } from '../notifyMultiplayer';
import type { DmTurnHost } from '../dmTurn/types';

export type PersistGameUpdateOpts = {
    notify?: boolean;
    bumpVersion?: boolean;
};

export async function persistGameUpdate(
    host: DmTurnHost,
    gameId: string,
    game: GameRecord,
    opts?: PersistGameUpdateOpts
): Promise<void> {
    if (opts?.bumpVersion) {
        bumpLastUpdateAt(game);
    }
    await saveGameWithRetry(host.env, game);
    host.rememberGame(game);
    host.broadcastGameUpdate(gameId, game, {
        type: 'gameUpdate',
        gameState: game,
        timestamp: Date.now()
    });
    if (opts?.notify !== false) {
        void notifyMultiplayerGameUpdate(host.env, game);
    }
}
