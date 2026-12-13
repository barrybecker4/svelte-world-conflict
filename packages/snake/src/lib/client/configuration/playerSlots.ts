import type { AiDifficulty, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';

export function getNextSlotIndex(slots: PlayerSlot[]): number {
    const used = new Set(slots.map(s => s.slotIndex));
    for (let i = 0; i < SNAKE_CONSTANTS.MAX_PLAYERS; i++) {
        if (!used.has(i)) return i;
    }
    throw new Error('No free player slot');
}

/** Host plus open seats so a full table (up to MAX_PLAYERS) is ready without "+ Open Slot". */
export function createDefaultSlots(playerName: string): PlayerSlot[] {
    const slots: PlayerSlot[] = [{ slotIndex: 0, type: 'Set', name: playerName }];
    for (let i = 1; i < SNAKE_CONSTANTS.MAX_PLAYERS; i++) {
        slots.push({ slotIndex: i, type: 'Open' });
    }
    return slots;
}

function tryAppend(slots: PlayerSlot[], create: (slotIndex: number) => PlayerSlot): PlayerSlot[] | null {
    if (slots.length >= SNAKE_CONSTANTS.MAX_PLAYERS) return null;
    return [...slots, create(getNextSlotIndex(slots))];
}

export function addOpenSlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    return tryAppend(slots, slotIndex => ({ slotIndex, type: 'Open' }));
}

function lastAiDifficulty(slots: PlayerSlot[]): AiDifficulty {
    for (let i = slots.length - 1; i >= 0; i--) {
        const slot = slots[i]!;
        if (slot.type === 'AI' && slot.difficulty) return slot.difficulty;
    }
    return 'easy';
}

export function addAISlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    const difficulty = lastAiDifficulty(slots);
    return tryAppend(slots, slotIndex => ({
        slotIndex,
        type: 'AI',
        name: getPlayerDefaultName(slotIndex),
        difficulty
    }));
}

export function removeSlot(slots: PlayerSlot[], slotIndex: number): PlayerSlot[] | null {
    if (slotIndex === 0 || slots.length <= SNAKE_CONSTANTS.MIN_PLAYERS) return null;
    return slots.filter(s => s.slotIndex !== slotIndex);
}

export function setSlotDifficulty(slots: PlayerSlot[], slotIndex: number, difficulty: AiDifficulty): PlayerSlot[] {
    return slots.map(s => (s.slotIndex === slotIndex ? { ...s, difficulty } : s));
}

export function setSlot0Name(slots: PlayerSlot[], name: string): PlayerSlot[] {
    return slots.map(slot => (slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot));
}
