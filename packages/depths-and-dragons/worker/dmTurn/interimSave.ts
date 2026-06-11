import type { GameRecord } from '@dnd/game-core/types';
import { dndWarn } from '../dndLog';
import { persistGameUpdate } from '../session/persistGameUpdate';
import type { DmTurnHost } from './types';

export async function tryInterimPersist(
    host: DmTurnHost,
    gameId: string,
    game: GameRecord,
    logCode: string,
    threadId: string,
    opts?: { notify?: boolean; bumpVersion?: boolean }
): Promise<void> {
    try {
        await persistGameUpdate(host, gameId, game, opts);
    } catch (e) {
        dndWarn(gameId, logCode, {
            error: e instanceof Error ? e.message : String(e),
            threadId
        });
    }
}
