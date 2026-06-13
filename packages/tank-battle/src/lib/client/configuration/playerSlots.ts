import type { AiDifficulty, PlayerSlot } from '$lib/game/entities/gameTypes';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { getPlayerDefaultName } from '$lib/game/constants/playerConfigs';

export function getNextSlotIndex(slots: PlayerSlot[]): number {
    const used = new Set(slots.map(s => s.slotIndex));
    for (let i = 0; i < TANK_BATTLE_CONSTANTS.MAX_PLAYERS; i++) {
        if (!used.has(i)) return i;
    }
    return TANK_BATTLE_CONSTANTS.MAX_PLAYERS - 1;
}

export function createDefaultSlots(playerName: string): PlayerSlot[] {
    return [
        { slotIndex: 0, type: 'Set', name: playerName },
        { slotIndex: 1, type: 'Open' }
    ];
}

export function addOpenSlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    if (slots.length >= TANK_BATTLE_CONSTANTS.MAX_PLAYERS) return null;
    const idx = getNextSlotIndex(slots);
    return [...slots, { slotIndex: idx, type: 'Open' }];
}

export function addAISlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    if (slots.length >= TANK_BATTLE_CONSTANTS.MAX_PLAYERS) return null;

    const openSlot = slots.find(s => s.type === 'Open' && s.slotIndex !== 0);
    if (openSlot) {
        return slots.map(s =>
            s.slotIndex === openSlot.slotIndex
                ? {
                      slotIndex: s.slotIndex,
                      type: 'AI',
                      name: getPlayerDefaultName(s.slotIndex),
                      difficulty: 'easy' as const
                  }
                : s
        );
    }

    const idx = getNextSlotIndex(slots);
    return [...slots, { slotIndex: idx, type: 'AI', name: getPlayerDefaultName(idx), difficulty: 'easy' }];
}

export function removeSlot(slots: PlayerSlot[], slotIndex: number): PlayerSlot[] | null {
    if (slotIndex === 0 || slots.length <= TANK_BATTLE_CONSTANTS.MIN_PLAYERS) return null;
    return slots.filter(s => s.slotIndex !== slotIndex);
}

export function setSlotDifficulty(
    slots: PlayerSlot[],
    slotIndex: number,
    difficulty: AiDifficulty
): PlayerSlot[] {
    return slots.map(s => (s.slotIndex === slotIndex ? { ...s, difficulty } : s));
}

export function setSlot0Name(slots: PlayerSlot[], name: string): PlayerSlot[] {
    return slots.map(slot =>
        slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot
    );
}
