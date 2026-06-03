import type { GameRecord } from '../../types';
import type { SheetDelta } from '../../bookkeeping/schema';
import { applySheetDelta } from './applySheetDelta';
import { normalizeCharacterSheet } from './sheetDefaults';
import { resolveSheetKey } from '../sheetKeys';

/** Apply Sheet delta records from a Bookkeeping diff to Character sheets. */
export function applySheetDeltasFromBookkeeping(game: GameRecord, deltas: SheetDelta[]): void {
    const sheets = { ...game.dnd.sheets };
    for (const delta of deltas) {
        const key = resolveSheetKey(sheets, delta.sheetId);
        if (key) {
            sheets[key] = applySheetDelta(normalizeCharacterSheet(sheets[key]!), delta);
        }
    }
    game.dnd.sheets = sheets;
}
