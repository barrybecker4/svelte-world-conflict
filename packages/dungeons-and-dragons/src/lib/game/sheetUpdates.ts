import type { CharacterSheet, GameRecord } from './types';
import type { BookkeepingDiff, SheetDelta } from './bookkeeping';

function applySheetDelta(sheet: CharacterSheet, delta: SheetDelta): CharacterSheet {
    const next = { ...sheet, inventory: [...sheet.inventory], conditions: [...sheet.conditions] };

    if (delta.hp) {
        next.hp = {
            current: delta.hp.current ?? next.hp.current,
            max: delta.hp.max ?? next.hp.max
        };
    }
    if (delta.inventoryAdd) {
        for (const item of delta.inventoryAdd) {
            const existing = next.inventory.find((i) => i.id === item.id);
            if (existing) {
                existing.quantity = (existing.quantity ?? 1) + (item.quantity ?? 1);
            } else {
                next.inventory.push({ ...item, quantity: item.quantity ?? 1 });
            }
        }
    }
    if (delta.inventoryRemove) {
        next.inventory = next.inventory.filter((i) => !delta.inventoryRemove!.includes(i.id));
    }
    if (delta.conditionAdd) {
        for (const c of delta.conditionAdd) {
            if (!next.conditions.includes(c)) next.conditions.push(c);
        }
    }
    if (delta.conditionRemove) {
        next.conditions = next.conditions.filter((c) => !delta.conditionRemove!.includes(c));
    }
    if (delta.xp !== undefined) next.xp = delta.xp;
    if (delta.gold !== undefined) next.gold = delta.gold;
    if (delta.notesAppend) next.notes = (next.notes ? next.notes + '\n' : '') + delta.notesAppend;

    return next;
}

export function applyBookkeepingDiff(game: GameRecord, diff: BookkeepingDiff, now: number): void {
    const sheets = { ...game.dnd.sheets };
    for (const delta of diff.deltas) {
        const sheet = sheets[delta.sheetId];
        if (sheet) {
            sheets[delta.sheetId] = applySheetDelta(sheet, delta);
        }
    }
    game.dnd.sheets = sheets;

    for (const ev of diff.events) {
        game.dnd.log.recentEvents.push({
            t: now,
            kind: ev.kind,
            text: ev.text,
            actors: ev.actors
        });
    }
}
