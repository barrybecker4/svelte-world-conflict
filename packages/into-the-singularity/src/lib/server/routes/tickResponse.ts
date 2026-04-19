import type { GameRecord, GameState, GameStateData } from '$lib/game/types';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { serializeGameStateForResponse, getHumanPlayerIds } from '$lib/server/api-utils';

export function getSerializedStateForResponse(updatedGame: GameRecord | null): GameStateData | undefined {
    if (!updatedGame?.gameState) {
        return undefined;
    }
    const rawState = updatedGame.gameState as GameState | import('$lib/game/types').GameStateData;
    const deserialized = deserializeGameState(rawState);
    const humanPlayerIds = getHumanPlayerIds(updatedGame);
    const humanIds = humanPlayerIds.size > 0 ? humanPlayerIds : undefined;
    return serializeGameStateForResponse(deserialized, humanIds);
}

export function formatCurrentDateForResponse(updatedState: GameState | null | undefined): string | undefined {
    if (!updatedState?.currentDate) {
        return undefined;
    }
    const currentDate = updatedState.currentDate;
    if (currentDate instanceof Date) {
        return currentDate.toISOString();
    }
    return String(currentDate);
}

export function buildTickResponsePayload(
    stateChanged: boolean,
    updatedGame: GameRecord | null,
    serializedState: GameStateData | undefined,
    winnerCompanyName: string | null
): Record<string, unknown> {
    const message = stateChanged ? 'Tick processed, state updated' : 'Tick processed, no changes';
    return {
        success: true,
        stateChanged,
        currentDate: formatCurrentDateForResponse(updatedGame?.gameState),
        gameState: serializedState,
        lastUpdateAt: updatedGame?.lastUpdateAt,
        ...(updatedGame?.players?.length ? { players: updatedGame.players } : {}),
        status: updatedGame?.status,
        winnerCompanyId: updatedGame?.winnerCompanyId,
        winnerCompanyName: winnerCompanyName ?? undefined,
        endReason: updatedGame?.endReason,
        message
    };
}
