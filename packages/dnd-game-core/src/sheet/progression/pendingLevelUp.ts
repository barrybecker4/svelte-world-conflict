import type { CharacterSheet, GameRecord } from '../../types';
import type { LevelUpChange } from './levelAdvancement';
import { levelFromXp, spellSlotsForClassLevel } from './levelAdvancement';
import type { LevelUpStep, PendingLevelUp } from './levelUpTypes';

const ASI_LEVELS = new Set([4, 8, 12, 16, 19]);

function classKey(charClass: string): string {
    return charClass.trim().toLowerCase();
}

function isFullCaster(charClass: string): boolean {
    return ['bard', 'cleric', 'druid', 'sorcerer', 'wizard'].includes(classKey(charClass));
}

function isWarlock(charClass: string): boolean {
    return classKey(charClass) === 'warlock';
}

function gainsSpellPick(charClass: string, targetLevel: number): boolean {
    if (targetLevel <= 1) return false;
    return isFullCaster(charClass) || isWarlock(charClass);

}

export function buildLevelUpSteps(charClass: string, targetLevel: number): LevelUpStep[] {
    const steps: LevelUpStep[] = ['hp'];
    if (ASI_LEVELS.has(targetLevel)) steps.push('asi');
    if (gainsSpellPick(charClass, targetLevel)) steps.push('spell');
    return steps;
}

export function computePendingLevelUp(sheet: CharacterSheet): PendingLevelUp | null {
    const earnedLevel = levelFromXp(sheet.xp ?? 0);
    if (earnedLevel <= sheet.level) return null;

    const targetLevel = sheet.level + 1;

    return {
        targetLevel,
        fromLevel: sheet.level,
        steps: buildLevelUpSteps(sheet.class, targetLevel),
        completedSteps: [],
        createdAt: Date.now()
    };
}

export function pendingLevelUpPreview(sheet: CharacterSheet, pending: PendingLevelUp): LevelUpChange {
    const spellSlotsBefore = {
        byLevel: Object.fromEntries(
            Object.entries(sheet.spellSlots?.byLevel ?? {}).map(([k, v]) => [k, { ...v }])
        )
    };
    const newSlots = spellSlotsForClassLevel(sheet.class, pending.targetLevel);

    return {
        sheetId: String(sheet.ownerSlot),
        name: sheet.name,
        fromLevel: pending.fromLevel,
        toLevel: pending.targetLevel,
        hpBefore: { ...sheet.hp },
        hpAfter: { ...sheet.hp },
        spellSlotsBefore,
        spellSlotsAfter: { byLevel: { ...newSlots.byLevel } }
    };
}

export function hasIncompletePendingLevelUp(game: GameRecord, sheetId: string): boolean {
    const pending = game.dnd.pendingLevelUps?.[sheetId];
    if (!pending) return false;
    return pending.completedSteps.length < pending.steps.length;
}

/** Drop orphaned or already-resolved ceremonies so chat is not blocked spuriously. */
export function reconcilePendingLevelUps(game: GameRecord): boolean {
    const pendingMap = game.dnd.pendingLevelUps;
    if (!pendingMap) return false;

    let changed = false;
    for (const sheetId of Object.keys(pendingMap)) {
        const pending = pendingMap[sheetId]!;
        if (!hasIncompletePendingLevelUp(game, sheetId)) {
            delete pendingMap[sheetId];
            changed = true;
            continue;
        }
        const sheet = game.dnd.sheets[sheetId];
        if (!sheet) {
            delete pendingMap[sheetId];
            changed = true;
            continue;
        }
        const step = currentPendingStep(pending);
        if (sheet.level > pending.targetLevel) {
            delete pendingMap[sheetId];
            changed = true;
            continue;
        }
        if (sheet.level >= pending.targetLevel && step === 'hp') {
            delete pendingMap[sheetId];
            changed = true;
        }
    }
    if (changed && Object.keys(pendingMap).length === 0) {
        delete game.dnd.pendingLevelUps;
    }
    return changed;
}

export function currentPendingStep(pending: PendingLevelUp): LevelUpStep | null {
    if (pending.completedSteps.length >= pending.steps.length) return null;
    return pending.steps[pending.completedSteps.length] ?? null;
}

export function enqueuePendingLevelUp(
    game: GameRecord,
    sheetId: string
): { pending: PendingLevelUp; preview: LevelUpChange } | null {
    const sheet = game.dnd.sheets[sheetId];
    if (!sheet) return null;

    if (hasIncompletePendingLevelUp(game, sheetId)) return null;

    const pending = computePendingLevelUp(sheet);
    if (!pending) return null;

    if (!game.dnd.pendingLevelUps) game.dnd.pendingLevelUps = {};
    game.dnd.pendingLevelUps[sheetId] = pending;

    return { pending, preview: pendingLevelUpPreview(sheet, pending) };
}

export function enqueueNextPendingLevelUpIfNeeded(
    game: GameRecord,
    sheetId: string
): { pending: PendingLevelUp; preview: LevelUpChange } | null {
    return enqueuePendingLevelUp(game, sheetId);
}
