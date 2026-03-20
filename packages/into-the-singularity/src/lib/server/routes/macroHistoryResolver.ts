import { getGameState } from '$lib/server/game/GameLoopService';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getHumanPlayerIds } from '$lib/server/api-utils';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';

type MacroPoint = { date: Date | string; indicators: unknown };
type SerializedMacroPoint = { date: string; indicators: unknown };

export type MacroHistoryResolution =
    | { kind: 'ok'; macroHistory: MacroPoint[] | SerializedMacroPoint[]; currentDate: Date | string }
    | { kind: 'notFound' }
    | { kind: 'stateMissing' };

export function getMacroDataFromMemory(
    gameId: string
): { macroHistory: MacroPoint[]; currentDate: Date | string } | null {
    const inMemoryState = getGameState(gameId);
    if (!inMemoryState?.macroHistory) {
        return null;
    }
    return {
        macroHistory: inMemoryState.macroHistory,
        currentDate: inMemoryState.currentDate
    };
}

export async function resolveMacroHistoryData(
    gameId: string,
    platform: App.Platform
): Promise<MacroHistoryResolution> {
    const fromMemory = getMacroDataFromMemory(gameId);
    if (fromMemory) {
        return {
            kind: 'ok',
            macroHistory: fromMemory.macroHistory,
            currentDate: fromMemory.currentDate
        };
    }

    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) {
        return { kind: 'notFound' };
    }
    if (!game.gameState) {
        return { kind: 'stateMissing' };
    }

    const humanPlayerIds = getHumanPlayerIds(game);
    const humanIdsOptional = humanPlayerIds.size > 0 ? humanPlayerIds : undefined;
    const serialized = serializeGameState(game.gameState, humanIdsOptional);
    return {
        kind: 'ok',
        macroHistory: serialized.macroHistory || [],
        currentDate: serialized.currentDate
    };
}
