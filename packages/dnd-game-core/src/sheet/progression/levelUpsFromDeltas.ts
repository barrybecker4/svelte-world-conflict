import type { SheetDelta } from '../../bookkeeping/schema';
import type { GameRecord } from '../../types';
import type { LevelUpChange } from './levelAdvancement';
import { enqueuePendingLevelUp } from './pendingLevelUp';
import { resolveSheetKey } from '../sheetKeys';

export function levelUpsFromBookkeepingDeltas(
    game: GameRecord,
    deltas: SheetDelta[]
): LevelUpChange[] {
    const levelUps: LevelUpChange[] = [];
    for (const delta of deltas) {
        if (delta.xpAdd === undefined && delta.xp === undefined) continue;
        const sheetKey = resolveSheetKey(game.dnd.sheets, delta.sheetId) ?? String(delta.sheetId);
        const enqueued = enqueuePendingLevelUp(game, sheetKey);
        if (enqueued) levelUps.push(enqueued.preview);
    }
    return levelUps;
}
