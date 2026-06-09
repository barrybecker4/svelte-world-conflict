import { abilityModifier } from '../../dice/dnd5eModifiers';
import { rollDie } from '../../dice/dice';
import type { SheetDelta } from '../../bookkeeping/schema';
import type { CharacterSheet, GameRecord } from '../../types';
import { classHitDie } from '../../character/creation/starterCombatStats';
import { applySheetDelta } from '../apply/applySheetDelta';
import {
    mergeSpellSlotsOnLevelUp,
    spellSlotsForClassLevel,
    type LevelUpChange
} from './levelAdvancement';
import type {
    AbilityKey,
    LevelUpAsiChoices,
    LevelUpHpChoices,
    LevelUpSpellChoices,
    LevelUpStep,
    LevelUpStepChoices,
    PendingLevelUp
} from './levelUpTypes';
import {
    currentPendingStep,
    enqueueNextPendingLevelUpIfNeeded,
    hasIncompletePendingLevelUp
} from './pendingLevelUp';

const ABILITY_KEYS: AbilityKey[] = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];

export class LevelUpCommitError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'LevelUpCommitError';
    }
}

function averageHpGain(charClass: string, abilities: CharacterSheet['abilities']): number {
    const die = classHitDie(charClass);
    const conMod = abilityModifier(abilities.CON);
    return Math.max(1, Math.floor(die / 2) + 1 + conMod);
}

function rolledHpGain(charClass: string, abilities: CharacterSheet['abilities'], rng: () => number): number {
    const die = classHitDie(charClass);
    const conMod = abilityModifier(abilities.CON);
    return Math.max(1, rollDie(die, rng) + conMod);
}

function validateAsiChoices(choices: LevelUpAsiChoices, sheet: CharacterSheet): void {
    const adds = choices.abilityAdd;
    const entries = ABILITY_KEYS.filter((k) => adds[k] !== undefined && adds[k]! > 0);
    if (entries.length === 0) throw new LevelUpCommitError('Choose at least one ability score increase.');

    let total = 0;
    for (const key of entries) {
        const add = adds[key]!;
        if (add !== 1 && add !== 2) {
            throw new LevelUpCommitError('Each ability increase must be +1 or +2.');
        }
        total += add;
        const next = sheet.abilities[key] + add;
        if (next > 20) {
            throw new LevelUpCommitError(`${key} cannot exceed 20.`);
        }
    }
    if (total !== 2) throw new LevelUpCommitError('Ability score improvements must total +2.');
    if (entries.length === 2 && (adds[entries[0]!] !== 1 || adds[entries[1]!] !== 1)) {
        throw new LevelUpCommitError('Two ability picks must each be +1.');
    }
}

function validateSpellChoices(choices: LevelUpSpellChoices): void {
    if (choices.spells.length === 0) {
        throw new LevelUpCommitError('Choose at least one spell.');
    }
    for (const spell of choices.spells) {
        if (!spell.id.trim() || !spell.name.trim()) {
            throw new LevelUpCommitError('Each spell needs an id and name.');
        }
    }
}

function buildHpDelta(
    sheet: CharacterSheet,
    pending: PendingLevelUp,
    choices: LevelUpHpChoices
): { delta: SheetDelta; rollTotal?: number } {
    const oldMax = sheet.hp.max;
    let hpGain: number;
    let rollTotal: number | undefined;

    if (choices.mode === 'roll') {
        if (pending.hpRollPreview === undefined) {
            throw new LevelUpCommitError('Roll hit die before confirming HP.');
        }
        if (choices.rollTotal !== pending.hpRollPreview) {
            throw new LevelUpCommitError('HP roll does not match your rolled total.');
        }
        rollTotal = pending.hpRollPreview;
        hpGain = rollTotal;
    } else {
        if (pending.hpRollPreview !== undefined) {
            throw new LevelUpCommitError('You already rolled for HP; confirm that roll or start a new level-up.');
        }
        hpGain = averageHpGain(sheet.class, sheet.abilities);
    }

    const newMax = oldMax + hpGain;
    const newCurrent = Math.min(newMax, sheet.hp.current + hpGain);

    return {
        delta: {
            sheetId: String(sheet.ownerSlot),
            level: pending.targetLevel,
            hp: { max: newMax, current: newCurrent },
            hpGainMode: choices.mode
        },
        rollTotal
    };
}

function buildAsiDelta(sheet: CharacterSheet, choices: LevelUpAsiChoices): SheetDelta {
    validateAsiChoices(choices, sheet);
    return {
        sheetId: String(sheet.ownerSlot),
        abilityAdd: { ...choices.abilityAdd }
    };
}

function buildSpellDelta(sheet: CharacterSheet, choices: LevelUpSpellChoices): SheetDelta {
    validateSpellChoices(choices);
    return {
        sheetId: String(sheet.ownerSlot),
        spellAdd: choices.spells.map((s) => ({
            id: s.id,
            name: s.name,
            level: s.level,
            prepared: s.prepared
        }))
    };
}

function applySpellSlotLevelUp(sheet: CharacterSheet, targetLevel: number): void {
    const spellSlotsBefore = {
        byLevel: Object.fromEntries(
            Object.entries(sheet.spellSlots?.byLevel ?? {}).map(([k, v]) => [k, { ...v }])
        )
    };
    const newSlots = spellSlotsForClassLevel(sheet.class, targetLevel);
    sheet.spellSlots = mergeSpellSlotsOnLevelUp(spellSlotsBefore, newSlots);
}

export interface LevelUpCommitResult {
    sheet: CharacterSheet;
    deltas: SheetDelta[];
    change: LevelUpChange;
    completed: boolean;
    nextPending: PendingLevelUp | null;
    rollTotal?: number;
}

export function applyLevelUpStepCommit(
    game: GameRecord,
    sheetId: string,
    step: LevelUpStep,
    choices: LevelUpStepChoices,
    rng: () => number = Math.random
): LevelUpCommitResult {
    const pending = game.dnd.pendingLevelUps?.[sheetId];
    if (!pending) throw new LevelUpCommitError('No level-up ceremony in progress.');

    const expected = currentPendingStep(pending);
    if (expected !== step) {
        throw new LevelUpCommitError(`Expected level-up step "${expected ?? 'none'}", not "${step}".`);
    }

    const sheet = game.dnd.sheets[sheetId];
    if (!sheet) throw new LevelUpCommitError('Character sheet not found.');

    const hpBefore = { ...sheet.hp };
    const spellSlotsBefore = {
        byLevel: Object.fromEntries(
            Object.entries(sheet.spellSlots?.byLevel ?? {}).map(([k, v]) => [k, { ...v }])
        )
    };

    let delta: SheetDelta;
    let rollTotal: number | undefined;

    if (step === 'hp') {
        const hpChoices = choices as LevelUpHpChoices;
        if (hpChoices.mode !== 'average' && hpChoices.mode !== 'roll') {
            throw new LevelUpCommitError('HP choice must be average or roll.');
        }
        const built = buildHpDelta(sheet, pending, hpChoices);
        delta = built.delta;
        rollTotal = built.rollTotal;
    } else if (step === 'asi') {
        delta = buildAsiDelta(sheet, choices as LevelUpAsiChoices);
    } else {
        delta = buildSpellDelta(sheet, choices as LevelUpSpellChoices);
    }

    let nextSheet = applySheetDelta(sheet, delta);
    if (step === 'hp') {
        applySpellSlotLevelUp(nextSheet, pending.targetLevel);
    }
    game.dnd.sheets[sheetId] = nextSheet;

    pending.completedSteps = [...pending.completedSteps, step];
    const completed = pending.completedSteps.length >= pending.steps.length;

    let nextPending: PendingLevelUp | null = null;
    if (completed) {
        delete game.dnd.pendingLevelUps![sheetId];
        if (Object.keys(game.dnd.pendingLevelUps!).length === 0) {
            delete game.dnd.pendingLevelUps;
        }
        const next = enqueueNextPendingLevelUpIfNeeded(game, sheetId);
        nextPending = next?.pending ?? null;
    }

    const change: LevelUpChange = {
        sheetId,
        name: nextSheet.name,
        fromLevel: pending.fromLevel,
        toLevel: pending.targetLevel,
        hpBefore,
        hpAfter: { ...nextSheet.hp },
        spellSlotsBefore,
        spellSlotsAfter: {
            byLevel: Object.fromEntries(
                Object.entries(nextSheet.spellSlots?.byLevel ?? {}).map(([k, v]) => [k, { ...v }])
            )
        }
    };

    return {
        sheet: nextSheet,
        deltas: [delta],
        change,
        completed,
        nextPending,
        rollTotal
    };
}

export function rollHpForPreview(
    sheet: CharacterSheet,
    rng: () => number = Math.random
): number {
    return rolledHpGain(sheet.class, sheet.abilities, rng);
}

export function applyHpRollPreview(
    game: GameRecord,
    sheetId: string,
    rng: () => number = Math.random
): number {
    const pending = game.dnd.pendingLevelUps?.[sheetId];
    if (!pending || !hasIncompletePendingLevelUp(game, sheetId)) {
        throw new LevelUpCommitError('No level-up ceremony in progress.');
    }
    if (currentPendingStep(pending) !== 'hp') {
        throw new LevelUpCommitError('HP roll is only available during the hit points step.');
    }
    if (pending.hpRollPreview !== undefined) {
        throw new LevelUpCommitError('You already rolled for HP this level.');
    }

    const sheet = game.dnd.sheets[sheetId];
    if (!sheet) throw new LevelUpCommitError('Character sheet not found.');

    const rollTotal = rollHpForPreview(sheet, rng);
    pending.hpRollPreview = rollTotal;
    return rollTotal;
}

export function previewAverageHpGain(sheet: CharacterSheet): number {
    return averageHpGain(sheet.class, sheet.abilities);
}

export function previewNewMaxHp(sheet: CharacterSheet, hpGain: number): number {
    return sheet.hp.max + hpGain;
}
