import type { CharacterSheet } from '../../types';
import type { SheetDelta } from '../../bookkeeping/schema';
import { applyCurrencyDelta } from './currency';
import { normalizeCharacterSheet } from './sheetDefaults';
import { slotLevelKey } from '../../spell/spellSlots';

function cloneSheetForDelta(sheet: CharacterSheet): CharacterSheet {
    return normalizeCharacterSheet({
        ...sheet,
        inventory: [...sheet.inventory],
        conditions: [...sheet.conditions],
        spells: [...sheet.spells],
        languages: [...(sheet.languages ?? ['Common'])],
        features: [...(sheet.features ?? [])],
        spellSlots: {
            byLevel: Object.fromEntries(
                Object.entries(sheet.spellSlots?.byLevel ?? {}).map(([k, v]) => [k, { ...v }])
            )
        }
    });
}

function applyHpDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (!delta.hp) return;
    sheet.hp = {
        current: delta.hp.current ?? sheet.hp.current,
        max: delta.hp.max ?? sheet.hp.max
    };
}

function applyInventoryDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (delta.inventoryAdd) {
        for (const item of delta.inventoryAdd) {
            const existing = sheet.inventory.find((i) => i.id === item.id);
            if (existing) {
                existing.quantity = (existing.quantity ?? 1) + (item.quantity ?? 1);
            } else {
                sheet.inventory.push({ ...item, quantity: item.quantity ?? 1 });
            }
        }
    }
    if (delta.inventoryRemove) {
        sheet.inventory = sheet.inventory.filter((i) => !delta.inventoryRemove!.includes(i.id));
    }
}

function applyConditionDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (delta.conditionAdd) {
        for (const c of delta.conditionAdd) {
            if (!sheet.conditions.includes(c)) sheet.conditions.push(c);
        }
    }
    if (delta.conditionRemove) {
        sheet.conditions = sheet.conditions.filter((c) => !delta.conditionRemove!.includes(c));
    }
}

function applySpellAndSlotDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (delta.spellAdd) {
        for (const spell of delta.spellAdd) {
            if (!sheet.spells.some((s) => s.id === spell.id)) {
                sheet.spells.push(spell);
            }
        }
    }
    if (delta.spellRemove) {
        sheet.spells = sheet.spells.filter((s) => !delta.spellRemove!.includes(s.id));
    }
    if (delta.languageAdd) {
        for (const lang of delta.languageAdd) {
            if (!sheet.languages.includes(lang)) sheet.languages.push(lang);
        }
    }
    if (delta.languageRemove) {
        sheet.languages = sheet.languages.filter((l) => !delta.languageRemove!.includes(l));
    }
    if (delta.featureAdd) {
        for (const feat of delta.featureAdd) {
            if (!sheet.features.includes(feat)) sheet.features.push(feat);
        }
    }
    if (delta.featureRemove) {
        sheet.features = sheet.features.filter((f) => !delta.featureRemove!.includes(f));
    }
    if (delta.spellSlotUse) {
        const key = slotLevelKey(delta.spellSlotUse.level);
        const entry = sheet.spellSlots.byLevel[key];
        if (entry) {
            const count = delta.spellSlotUse.count ?? 1;
            entry.used = Math.min(entry.max, entry.used + count);
        }
    }
    if (delta.longRest) {
        for (const entry of Object.values(sheet.spellSlots.byLevel)) {
            entry.used = 0;
        }
    }
}

function applyAbilityDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (!delta.abilityAdd) return;
    for (const [key, add] of Object.entries(delta.abilityAdd)) {
        if (add === undefined || add <= 0) continue;
        const abilityKey = key as keyof CharacterSheet['abilities'];
        if (!(abilityKey in sheet.abilities)) continue;
        sheet.abilities[abilityKey] = Math.min(20, sheet.abilities[abilityKey] + add);
    }
}

export function applySheetDelta(sheet: CharacterSheet, delta: SheetDelta): CharacterSheet {
    const next = cloneSheetForDelta(sheet);

    applyHpDelta(next, delta);
    applyInventoryDelta(next, delta);
    applyConditionDelta(next, delta);

    if (delta.level !== undefined) next.level = delta.level;
    if (delta.xpAdd !== undefined) next.xp = (next.xp ?? 0) + delta.xpAdd;
    if (delta.xp !== undefined) next.xp = delta.xp;
    if (
        delta.goldAdd !== undefined ||
        delta.silverAdd !== undefined ||
        delta.gold !== undefined ||
        delta.silver !== undefined
    ) {
        const currency = applyCurrencyDelta(
            { gold: next.gold, silver: next.silver ?? 0 },
            {
                goldAdd: delta.goldAdd,
                silverAdd: delta.silverAdd,
                gold: delta.gold,
                silver: delta.silver
            }
        );
        next.gold = currency.gold;
        next.silver = currency.silver;
    }
    if (delta.notesAppend) next.notes = (next.notes ? next.notes + '\n' : '') + delta.notesAppend;

    applySpellAndSlotDelta(next, delta);
    applyAbilityDelta(next, delta);

    return next;
}
