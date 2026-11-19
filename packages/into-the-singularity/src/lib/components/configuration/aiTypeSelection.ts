import type { AiCompanyPreset, AiDifficulty, PlayerSlot } from '#lib/game/types.js';
import { AI_COMPANY_PRESET_LABELS, DEFAULT_AI_DIFFICULTY, isAiCompanyPreset } from '#lib/game/constants/index.js';

export function getAiTypeSelectionValue(slot: PlayerSlot): string {
    if (slot.type !== 'AI') return `standard:${DEFAULT_AI_DIFFICULTY}`;
    if (slot.aiCompanyPreset) return `preset:${slot.aiCompanyPreset}`;
    return `standard:${slot.difficulty || DEFAULT_AI_DIFFICULTY}`;
}

export function parseAiTypeSelectionValue(rawValue: string): {
    difficulty: AiDifficulty;
    aiCompanyPreset?: AiCompanyPreset;
} {
    if (rawValue.startsWith('preset:')) {
        const maybePreset = rawValue.slice('preset:'.length);
        if (isAiCompanyPreset(maybePreset)) {
            return { difficulty: DEFAULT_AI_DIFFICULTY, aiCompanyPreset: maybePreset };
        }
    }
    const maybeDifficulty = rawValue.slice('standard:'.length);
    const difficulty: AiDifficulty =
        maybeDifficulty === 'easy' || maybeDifficulty === 'medium' || maybeDifficulty === 'hard'
            ? maybeDifficulty
            : DEFAULT_AI_DIFFICULTY;
    return { difficulty };
}

export function shouldHideStanceForSlot(slot: PlayerSlot): boolean {
    return slot.type === 'AI' && Boolean(slot.aiCompanyPreset);
}

export function getUniquePresetCompanyName(
    preset: AiCompanyPreset,
    playerSlots: PlayerSlot[],
    currentSlotIndex?: number
): string {
    const baseName = AI_COMPANY_PRESET_LABELS[preset];
    const usedNames = new Set(
        playerSlots
            .filter(slot => slot.slotIndex !== currentSlotIndex)
            .map(slot => slot.name?.trim())
            .filter((name): name is string => Boolean(name))
    );
    if (!usedNames.has(baseName)) {
        return baseName;
    }
    let counter = 2;
    while (usedNames.has(`${baseName}${counter}`)) {
        counter += 1;
    }
    return `${baseName}${counter}`;
}
