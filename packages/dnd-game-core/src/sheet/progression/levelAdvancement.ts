import { abilityModifier } from '../../dice/dnd5eModifiers';
import { classHitDie } from '../../character/creation/starterCombatStats';
import { xpThresholdForLevel, XP_THRESHOLDS_BY_LEVEL } from './xpProgress';
import type { Abilities, CharacterSheet, SpellSlots } from '../../types';

const MAX_LEVEL = XP_THRESHOLDS_BY_LEVEL.length;

/** Simplified full-caster slot progression (levels 1–4). */
const FULL_CASTER_SLOTS: Readonly<Record<number, Readonly<Record<string, number>>>> = {
    1: { '1': 2 },
    2: { '1': 3 },
    3: { '1': 4, '2': 2 },
    4: { '1': 4, '2': 3 }
};

function classKey(charClass: string): string {
    return charClass.trim().toLowerCase();
}

function isFullCaster(charClass: string): boolean {
    return ['bard', 'cleric', 'druid', 'sorcerer', 'wizard'].includes(classKey(charClass));
}

function isWarlock(charClass: string): boolean {
    return classKey(charClass) === 'warlock';
}

export function maxHpForLevel(charClass: string, abilities: Abilities, level: number): number {
    const die = classHitDie(charClass);
    const conMod = abilityModifier(abilities.CON);
    const firstLevel = Math.max(1, die + conMod);
    if (level <= 1) return firstLevel;

    const perLevelGain = Math.max(1, Math.floor(die / 2) + 1 + conMod);
    return firstLevel + (level - 1) * perLevelGain;
}

export function levelFromXp(xp: number): number {
    let level = 1;
    for (let l = 2; l <= MAX_LEVEL; l++) {
        if (xp >= xpThresholdForLevel(l)) level = l;
        else break;
    }
    return level;
}

export function spellSlotsForClassLevel(charClass: string, level: number): SpellSlots {
    const byLevel: SpellSlots['byLevel'] = {};

    if (level < 1) return { byLevel };

    if (isFullCaster(charClass)) {
        const table = FULL_CASTER_SLOTS[Math.min(level, 4)] ?? FULL_CASTER_SLOTS[4]!;
        for (const [slotLevel, max] of Object.entries(table)) {
            byLevel[slotLevel] = { max, used: 0 };
        }
    } else if (isWarlock(charClass)) {
        byLevel['1'] = { max: level >= 2 ? 2 : 1, used: 0 };
    }

    return { byLevel };
}

export function mergeSpellSlotsOnLevelUp(before: SpellSlots, after: SpellSlots): SpellSlots {
    const byLevel: SpellSlots['byLevel'] = {};
    for (const [lvl, slot] of Object.entries(after.byLevel)) {
        const prev = before.byLevel[lvl];
        byLevel[lvl] = {
            max: slot.max,
            used: prev ? Math.min(prev.used, slot.max) : 0
        };
    }
    return { byLevel };
}

export interface LevelUpChange {
    sheetId: string;
    name: string;
    fromLevel: number;
    toLevel: number;
    hpBefore: { current: number; max: number };
    hpAfter: { current: number; max: number };
    spellSlotsBefore: SpellSlots;
    spellSlotsAfter: SpellSlots;
}

export function levelUpSheetFromXp(sheet: CharacterSheet): LevelUpChange | null {
    const targetLevel = levelFromXp(sheet.xp ?? 0);
    if (targetLevel <= sheet.level) return null;

    const fromLevel = sheet.level;
    const hpBefore = { current: sheet.hp.current, max: sheet.hp.max };
    const spellSlotsBefore = {
        byLevel: Object.fromEntries(
            Object.entries(sheet.spellSlots?.byLevel ?? {}).map(([k, v]) => [k, { ...v }])
        )
    };

    const oldMax = sheet.hp.max;
    const newMax = maxHpForLevel(sheet.class, sheet.abilities, targetLevel);
    const hpGain = newMax - oldMax;

    sheet.level = targetLevel;
    sheet.hp.max = newMax;
    sheet.hp.current = Math.min(newMax, sheet.hp.current + hpGain);

    const newSlots = spellSlotsForClassLevel(sheet.class, targetLevel);
    sheet.spellSlots = mergeSpellSlotsOnLevelUp(spellSlotsBefore, newSlots);

    return {
        sheetId: String(sheet.ownerSlot),
        name: sheet.name,
        fromLevel,
        toLevel: targetLevel,
        hpBefore,
        hpAfter: { ...sheet.hp },
        spellSlotsBefore,
        spellSlotsAfter: {
            byLevel: Object.fromEntries(
                Object.entries(sheet.spellSlots.byLevel).map(([k, v]) => [k, { ...v }])
            )
        }
    };
}
