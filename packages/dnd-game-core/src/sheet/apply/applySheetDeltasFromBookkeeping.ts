import type { GameRecord } from '../../types';
import type { SheetDelta } from '../../bookkeeping/schema';
import { applySheetDelta } from './applySheetDelta';
import { normalizeCharacterSheet } from './sheetDefaults';
import { resolveSheetKey } from '../sheetKeys';

/** Apply Sheet delta records from a Bookkeeping diff to PC or companion sheets. */
export function applySheetDeltasFromBookkeeping(game: GameRecord, deltas: SheetDelta[]): void {
    const sheets = { ...game.dnd.sheets };
    const companionSheets = { ...(game.dnd.companionSheets ?? {}) };
    for (const delta of deltas) {
        const pcKey = resolveSheetKey(sheets, delta.sheetId);
        if (pcKey) {
            sheets[pcKey] = applySheetDelta(normalizeCharacterSheet(sheets[pcKey]!), delta);
            continue;
        }
        const companionKey = resolveSheetKey(companionSheets, delta.sheetId);
        if (companionKey) {
            companionSheets[companionKey] = applySheetDelta(
                normalizeCharacterSheet(companionSheets[companionKey]!),
                delta
            );
        }
    }
    game.dnd.sheets = sheets;
    if (Object.keys(companionSheets).length > 0 || game.dnd.companionSheets) {
        game.dnd.companionSheets = companionSheets;
    }
}
