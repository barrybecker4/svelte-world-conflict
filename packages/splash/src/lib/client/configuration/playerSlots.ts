import type { AiDifficulty, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';

export function getNextSlotIndex(slots: PlayerSlot[]): number {
    const used = new Set(slots.map(s => s.slotIndex));
    for (let i = 0; i < SPLASH_CONSTANTS.MAX_PLAYERS; i++) {
        if (!used.has(i)) return i;
    }
    throw new Error('No free player slots');
}

export function createDefaultSlots(playerName: string): PlayerSlot[] {
    return [
        { slotIndex: 0, type: 'Set', name: playerName },
        { slotIndex: 1, type: 'AI', name: getPlayerDefaultName(1), difficulty: 'easy' }
    ];
}

function appendSlot(slots: PlayerSlot[], factory: (idx: number) => PlayerSlot): PlayerSlot[] | null {
    if (slots.length >= SPLASH_CONSTANTS.MAX_PLAYERS) return null;
    return [...slots, factory(getNextSlotIndex(slots))];
}

export function addOpenSlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    return appendSlot(slots, idx => ({ slotIndex: idx, type: 'Open' }));
}

export function addAISlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    return appendSlot(slots, idx => ({
        slotIndex: idx,
        type: 'AI',
        name: getPlayerDefaultName(idx),
        difficulty: 'easy'
    }));
}

export function removeSlot(slots: PlayerSlot[], slotIndex: number): PlayerSlot[] | null {
    if (slotIndex === 0 || slots.length <= SPLASH_CONSTANTS.MIN_PLAYERS) return null;
    return slots.filter(s => s.slotIndex !== slotIndex);
}

export function setSlotDifficulty(slots: PlayerSlot[], slotIndex: number, difficulty: AiDifficulty): PlayerSlot[] {
    return slots.map(s => (s.slotIndex === slotIndex ? { ...s, difficulty } : s));
}

export function setSlot0Name(slots: PlayerSlot[], name: string): PlayerSlot[] {
    return slots.map(slot => (slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot));
}
