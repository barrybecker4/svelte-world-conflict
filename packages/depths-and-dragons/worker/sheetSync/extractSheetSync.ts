import { parseSheetSyncDiff } from '@dnd/game-core/bookkeeping/sync/sheetSync';
import type { GameRecord } from '@dnd/game-core/types';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { LLMProvider } from '../llm';
import {
    buildSheetSyncSchemaHint,
    buildSheetSyncSystem,
    buildSheetSyncUser
} from '../prompts';
import { formatPlayerTurnsForBookkeeping } from '../narrative/formatChatForLlm';
import { dndLog, dndWarn } from '../dndLog';
import { coerceSheetSyncLlmJson } from './coerceSheetSyncLlmJson';

export async function extractSheetSync(
    gameId: string,
    provider: LLMProvider,
    narrative: string,
    userBatch: Parameters<typeof formatPlayerTurnsForBookkeeping>[0],
    game: GameRecord,
    presentSlots: number[],
    opts: { oocOnlyBeat: boolean; oocKnowledgeBeat?: boolean; beatPlan?: PlayerBeatPlan; threadId: string }
): Promise<{ deltas: import('@dnd/game-core/bookkeeping/schema').BookkeepingDiff['deltas'] }> {
    const playerTurns = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
    const witnessSheetIds =
        presentSlots.length > 0
            ? presentSlots.map(String)
            : Object.keys(game.dnd.sheets);
    const system = buildSheetSyncSystem({
        oocOnlyBeat: opts.oocOnlyBeat,
        oocKnowledgeBeat: opts.oocKnowledgeBeat
    });
    const user = buildSheetSyncUser(narrative, playerTurns, game, presentSlots, opts.beatPlan);
    const started = Date.now();
    const parsed = await provider.generateStructured({
        system,
        user,
        schemaHint: buildSheetSyncSchemaHint(),
        parse: (raw) => parseSheetSyncDiff(coerceSheetSyncLlmJson(raw, witnessSheetIds))
    });
    const deltas = parsed?.deltas ?? [];
    dndLog(gameId, 'sheet_sync_done', {
        ms: Date.now() - started,
        deltaCount: deltas.length,
        threadId: opts.threadId
    });
    if (!parsed) {
        dndWarn(gameId, 'sheet_sync_parse_failed', { threadId: opts.threadId });
    }
    return { deltas };
}
