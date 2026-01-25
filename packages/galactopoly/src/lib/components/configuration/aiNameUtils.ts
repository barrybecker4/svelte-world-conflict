import type { PlayerSlot } from '$lib/game/entities/gameTypes';

/**
 * Generate base AI name from difficulty level
 */
function getBaseAiName(difficulty: 'easy' | 'medium' | 'hard'): string {
    return `${difficulty} AI`;
}

/**
 * Check if a name already exists in player slots (case-insensitive)
 */
function nameExists(name: string, slots: PlayerSlot[], excludeSlotIndex?: number): boolean {
    const normalizedName = name.trim().toLowerCase();
    return slots.some(slot => {
        if (excludeSlotIndex !== undefined && slot.slotIndex === excludeSlotIndex) {
            return false;
        }
        const slotName = (slot.name || slot.defaultName || '').trim().toLowerCase();
        return slotName === normalizedName;
    });
}

/**
 * Generate a unique AI name based on difficulty, adding numbers only when needed
 */
export function generateUniqueAiName(
    difficulty: 'easy' | 'medium' | 'hard',
    existingSlots: PlayerSlot[],
    excludeSlotIndex?: number
): string {
    const baseName = getBaseAiName(difficulty);
    
    // If base name is unique, use it
    if (!nameExists(baseName, existingSlots, excludeSlotIndex)) {
        return baseName;
    }
    
    // Otherwise, add numbers starting from 2
    for (let i = 2; i <= 1000; i++) {
        const candidate = `${baseName} ${i}`;
        if (!nameExists(candidate, existingSlots, excludeSlotIndex)) {
            return candidate;
        }
    }
    
    // Extremely unlikely fallback
    return `${baseName} ${Date.now()}`;
}

/**
 * Update all AI player names to ensure uniqueness
 * This should be called whenever slots change or difficulties are updated
 */
export function updateAllAiNames(slots: PlayerSlot[]): PlayerSlot[] {
    return slots.map(slot => {
        if (slot.type === 'AI' && slot.difficulty) {
            const uniqueName = generateUniqueAiName(slot.difficulty, slots, slot.slotIndex);
            return {
                ...slot,
                name: uniqueName,
                defaultName: uniqueName
            };
        }
        return slot;
    });
}
