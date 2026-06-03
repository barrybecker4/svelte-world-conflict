import type { SheetDelta } from '../../bookkeeping/schema';
import type { GameRecord } from '../../types';
import { levelUpSheetFromXp, type LevelUpChange } from './levelAdvancement';
import { resolveSheetKey } from '../sheetKeys';

export function levelUpsFromBookkeepingDeltas(
    game: GameRecord,
    deltas: SheetDelta[]
): LevelUpChange[] {
    const levelUps: LevelUpChange[] = [];
    for (const delta of deltas) {
        if (delta.xpAdd === undefined && delta.xp === undefined) continue;
        const sheetKey = resolveSheetKey(game.dnd.sheets, delta.sheetId) ?? String(delta.sheetId);
        const sheet = game.dnd.sheets[sheetKey];
        if (!sheet) continue;
        const change = levelUpSheetFromXp(sheet);
        if (change) levelUps.push(change);
    }
    return levelUps;
}
