import type { GameRecord } from '#lib/game/types.js';
import type { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import type { ReduceSingularityResult } from '#lib/game/actions/reduce.js';
import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import { hydrateGameState, createSharePriceSidecar } from '#lib/game/simulation/hydrateGameState.js';
import { saveGameWithVersionRetry } from '../gameRoomPersistence';
import { notifyGameActionFromRoom, notifyGameSnapshotFromRoom } from '../roomNotifier';
import type { MutationLoopContext } from './types';

export async function persistMutationWithAction(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    action: SingularityWireAction,
    reduceResult: ReduceSingularityResult
): Promise<void> {
    const gameRecord = loop.gameRecord;
    gameRecord.gameState = loop.state;
    loop.state.actionSeq = (loop.state.actionSeq ?? 0) + 1;

    await saveGameWithVersionRetry(
        gameStorage,
        () => gameRecord,
        () => loop.state,
        reloaded => applyReloadedRecord(loop, reloaded)
    );

    if (workerUrl) {
        await notifyGameActionFromRoom(workerUrl, gameRecord.gameId, loop.state, action, reduceResult);
        await notifyGameSnapshotFromRoom(workerUrl, gameRecord.gameId, loop.state, gameRecord.players);
    }
}

export async function persistMutationSnapshotOnly(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined
): Promise<void> {
    const gameRecord = loop.gameRecord;
    gameRecord.gameState = loop.state;

    await saveGameWithVersionRetry(
        gameStorage,
        () => gameRecord,
        () => loop.state,
        reloaded => applyReloadedRecord(loop, reloaded)
    );

    if (workerUrl) {
        await notifyGameSnapshotFromRoom(workerUrl, gameRecord.gameId, loop.state, gameRecord.players);
    }
}

function applyReloadedRecord(loop: MutationLoopContext, reloaded: GameRecord): void {
    loop.gameRecord = reloaded;
    if (!reloaded.gameState) return;
    const deserialized = deserializeGameState(reloaded.gameState);
    hydrateGameState(deserialized);
    loop.state = deserialized;
    reloaded.gameState = deserialized;
    loop.broadcastState = createSharePriceSidecar(deserialized);
    loop.accumulatedDays = deserialized.simulationAccumulatedDays ?? loop.accumulatedDays;
    loop.lastSaveAt = Date.now();
}
