import type { CharacterSheet, GameRecord } from '../types';
import type { BookkeepingDiff, SheetDelta } from '../bookkeeping/bookkeeping';
import { applyCurrencyDelta } from './currency';
import { normalizeCharacterSheet } from './sheetDefaults';
import { slotLevelKey } from '../spell/spellSlots';
import { ensureGameParty } from '../party/partyMigration';
import { mergeAllGroups, validatePartyLayout } from '../party/partyLayout';
import { appendChatMessage } from '../chat/chatTail';
import { foldThreadSummariesOnRegroup } from '../event/compressedLog';
import { mergeVisualEntities } from '../visual/visualRegistry';
import {
    applyMapUpdate,
    ensureExplorationMap,
    shareExplorationAmongSlots,
    slotsWitnessingThread
} from '../map/explorationMap';
import { getScenarioById } from '../scenario/scenarios';
import { inferMapUpdate, mergeMapUpdates } from '../map/inferMapUpdate';

function resolveSheetKey(sheets: Record<string, CharacterSheet>, sheetId: string): string | null {
    if (sheets[sheetId]) return sheetId;
    const legacy = sheetId.match(/^sheet-(\d+)$/);
    if (legacy) {
        const slot = legacy[1]!;
        if (sheets[slot]) return slot;
    }
    for (const [key, sheet] of Object.entries(sheets)) {
        if (sheet.id === sheetId) return key;
    }
    return null;
}

function applySheetDelta(sheet: CharacterSheet, delta: SheetDelta): CharacterSheet {
    const next = normalizeCharacterSheet({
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

    if (delta.spellAdd) {
        for (const spell of delta.spellAdd) {
            if (!next.spells.some((s) => s.id === spell.id)) {
                next.spells.push(spell);
            }
        }
    }
    if (delta.spellRemove) {
        next.spells = next.spells.filter((s) => !delta.spellRemove!.includes(s.id));
    }
    if (delta.languageAdd) {
        for (const lang of delta.languageAdd) {
            if (!next.languages.includes(lang)) next.languages.push(lang);
        }
    }
    if (delta.languageRemove) {
        next.languages = next.languages.filter((l) => !delta.languageRemove!.includes(l));
    }
    if (delta.featureAdd) {
        for (const feat of delta.featureAdd) {
            if (!next.features.includes(feat)) next.features.push(feat);
        }
    }
    if (delta.featureRemove) {
        next.features = next.features.filter((f) => !delta.featureRemove!.includes(f));
    }
    if (delta.spellSlotUse) {
        const key = slotLevelKey(delta.spellSlotUse.level);
        const entry = next.spellSlots.byLevel[key];
        if (entry) {
            const count = delta.spellSlotUse.count ?? 1;
            entry.used = Math.min(entry.max, entry.used + count);
        }
    }
    if (delta.longRest) {
        for (const entry of Object.values(next.spellSlots.byLevel)) {
            entry.used = 0;
        }
    }

    return next;
}

export interface ApplyBookkeepingOptions {
    /** DM narrative for this turn — used to infer mapUpdate when the LLM omits it */
    narrative?: string;
}

export function applyBookkeepingDiff(
    game: GameRecord,
    diff: BookkeepingDiff,
    now: number,
    threadId: string,
    options?: ApplyBookkeepingOptions
): void {
    const sheets = { ...game.dnd.sheets };
    for (const delta of diff.deltas) {
        const key = resolveSheetKey(sheets, delta.sheetId);
        if (key) {
            sheets[key] = applySheetDelta(normalizeCharacterSheet(sheets[key]!), delta);
        }
    }
    game.dnd.sheets = sheets;

    for (const ev of diff.events) {
        game.dnd.log.recentEvents.push({
            t: now,
            kind: ev.kind,
            text: ev.text,
            actors: ev.actors,
            threadId
        });
    }

    if (diff.visualEntities?.length) {
        game.dnd.visualRegistry = mergeVisualEntities(
            game.dnd.visualRegistry,
            diff.visualEntities,
            now
        );
    }

    const scenario = getScenarioById(game.dnd.scenarioId);
    ensureExplorationMap(game, scenario?.startingLocation);
    if (game.dnd.explorationMap) {
        const witnessingSlots = slotsWitnessingThread(game, threadId);
        let mapUpdate = diff.mapUpdate;
        if (options?.narrative?.trim()) {
            const inferred = inferMapUpdate({
                map: game.dnd.explorationMap,
                narrative: options.narrative,
                eventTexts: diff.events.map((e) => ({ kind: e.kind, text: e.text })),
                witnessingSlots,
                bookkeepingHadMove: Boolean(diff.mapUpdate?.move?.length)
            });
            mapUpdate = mergeMapUpdates(mapUpdate, inferred);
        }
        if (
            mapUpdate &&
            (mapUpdate.discover?.length ||
                mapUpdate.move?.length ||
                mapUpdate.doorStates?.length ||
                mapUpdate.present?.length ||
                mapUpdate.clearPresent?.length ||
                mapUpdate.landmarks?.length)
        ) {
            applyMapUpdate(game.dnd.explorationMap, mapUpdate, witnessingSlots);
        }
    }

    if (diff.partyRegroup && game.dnd.party && game.dnd.party.groups.length > 1) {
        ensureGameParty(game);
        game.dnd.log = foldThreadSummariesOnRegroup(game.dnd.log);
        const slots = Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
        game.dnd.party = mergeAllGroups(game.dnd.party!, slots);
        validatePartyLayout(game.dnd.party, slots);
        const threadId = game.dnd.party.groups[0]!.threadId;
        appendChatMessage(game.dnd, {
            id: crypto.randomUUID(),
            t: now,
            authorSlot: 'DM',
            kind: 'system',
            threadId,
            text: 'The party regroups.'
        });
    }

    if (diff.partyRegroup && game.dnd.explorationMap) {
        shareExplorationOnPartyRegroup(game);
    }
}

export function shareExplorationOnPartyRegroup(game: GameRecord): void {
    if (!game.dnd.explorationMap) return;
    const slotKeys = Object.keys(game.dnd.sheets);
    shareExplorationAmongSlots(game.dnd.explorationMap, slotKeys);
}
