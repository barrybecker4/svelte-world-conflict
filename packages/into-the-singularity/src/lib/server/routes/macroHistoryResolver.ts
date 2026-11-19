import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { getHumanPlayerIds } from '#lib/server/api-utils.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';

type MacroPoint = { date: Date | string; indicators: unknown };
type SerializedMacroPoint = { date: string; indicators: unknown };

export type MacroHistoryResolution =
    | { kind: 'ok'; macroHistory: MacroPoint[] | SerializedMacroPoint[]; currentDate: Date | string }
    | { kind: 'notFound' }
    | { kind: 'stateMissing' };

export async function resolveMacroHistoryData(gameId: string, platform: App.Platform): Promise<MacroHistoryResolution> {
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
