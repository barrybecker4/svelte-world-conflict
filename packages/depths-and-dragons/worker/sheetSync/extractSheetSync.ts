import { parseSheetSyncDiff } from '@dnd/game-core/bookkeeping/sync/sheetSync';
import type { GameRecord } from '@dnd/game-core/types';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { LLMProvider } from '../llm';
import { buildSheetSyncSchemaHint, buildSheetSyncSystem, buildSheetSyncUser } from '../prompts';
import { formatPlayerTurnsForBookkeeping } from '../narrative/formatChatForLlm';
import { dndLog, dndWarn } from '../dndLog';
import { StructuredLlmParseError, structuredParseErrorDetail } from '../llm/structuredLlmDebug';
import { coerceSheetSyncLlmJson, type SheetInventoryIndex } from './coerceSheetSyncLlmJson';

const SHEET_SYNC_PARSE_RETRY_USER_SUFFIX =
    '\n\nRETRY: Your previous output was not valid sheet-sync JSON. Return ONLY {"deltas":[...]} with each entry including "sheetId". Never return a bare {"id","name"} item object. Use inventoryRemove: ["item-id"] for thrown/consumed items and inventoryAdd: [{id,name}] for loot. If no sheet changes, return {"deltas":[]}.';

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
    const witnessSheetIds = presentSlots.length > 0 ? presentSlots.map(String) : Object.keys(game.dnd.sheets);
    const inventoryBySheetId = buildInventoryIndex(game, witnessSheetIds);
    const system = buildSheetSyncSystem({
        oocOnlyBeat: opts.oocOnlyBeat,
        oocKnowledgeBeat: opts.oocKnowledgeBeat
    });
    const user = buildSheetSyncUser(narrative, playerTurns, game, presentSlots, opts.beatPlan);
    const started = Date.now();
    const parse = (raw: unknown) =>
        parseSheetSyncDiff(coerceSheetSyncLlmJson(raw, { witnessSheetIds, inventoryBySheetId }));

    let parsed: ReturnType<typeof parseSheetSyncDiff> | null = null;
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            parsed = await provider.generateStructured({
                system,
                user: attempt === 0 ? user : user + SHEET_SYNC_PARSE_RETRY_USER_SUFFIX,
                schemaHint: buildSheetSyncSchemaHint(),
                parse
            });
            lastError = undefined;
            break;
        } catch (e) {
            lastError = e;
            dndWarn(gameId, 'sheet_sync_parse_failed', {
                attempt,
                threadId: opts.threadId,
                provider: provider.name,
                ...structuredParseErrorDetail(e)
            });
            // Non-parse failures (provider/network) should still surface to the turn.
            if (!(e instanceof StructuredLlmParseError)) throw e;
        }
    }

    if (!parsed) {
        // Sheet sync is best-effort: combat/map bookkeeping already succeeded. Prefer empty deltas
        // over aborting the turn with a player-facing warning after coerce + retry.
        dndWarn(gameId, 'sheet_sync_parse_gave_up', {
            threadId: opts.threadId,
            ...structuredParseErrorDetail(lastError)
        });
        parsed = { deltas: [] };
    }

    const deltas = parsed.deltas ?? [];
    dndLog(gameId, 'sheet_sync_done', {
        ms: Date.now() - started,
        deltaCount: deltas.length,
        threadId: opts.threadId
    });
    return { deltas };
}

function buildInventoryIndex(game: GameRecord, witnessSheetIds: string[]): SheetInventoryIndex {
    const out: SheetInventoryIndex = {};
    for (const sheetId of witnessSheetIds) {
        const sheet = game.dnd.sheets[sheetId];
        if (!sheet) continue;
        out[sheetId] = sheet.inventory.map(i => ({ id: i.id, name: i.name }));
    }
    return out;
}
