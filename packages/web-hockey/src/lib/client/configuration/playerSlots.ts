import { DEFAULT_AI_DIFFICULTY, type AiDifficulty, type PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';

export function createDefaultSlots(playerName: string, tableSize = 2): PlayerSlot[] {
    const n = Math.min(WEB_HOCKEY_CONSTANTS.MAX_PLAYERS, Math.max(WEB_HOCKEY_CONSTANTS.MIN_PLAYERS, tableSize));
    const slots: PlayerSlot[] = [{ slotIndex: 0, type: 'Set', name: playerName }];
    for (let i = 1; i < n; i++) {
        slots.push({ slotIndex: i, type: 'Open' });
    }
    return slots;
}

/** Resize slot list to exactly `tableSize` seats (keeps slot 0). */
export function resizeSlots(slots: PlayerSlot[], tableSize: number, playerName: string): PlayerSlot[] {
    const n = Math.min(WEB_HOCKEY_CONSTANTS.MAX_PLAYERS, Math.max(WEB_HOCKEY_CONSTANTS.MIN_PLAYERS, tableSize));
    const byIndex = new Map(slots.map(s => [s.slotIndex, s]));
    const next: PlayerSlot[] = [];
    for (let i = 0; i < n; i++) {
        const existing = byIndex.get(i);
        if (existing) {
            next.push(existing);
        } else if (i === 0) {
            next.push({ slotIndex: 0, type: 'Set', name: playerName });
        } else {
            next.push({ slotIndex: i, type: 'Open' });
        }
    }
    if (next[0] && next[0].type === 'Set') {
        next[0] = { ...next[0], name: playerName };
    }
    return next;
}

export function setSlotType(
    slots: PlayerSlot[],
    slotIndex: number,
    type: 'Open' | 'AI' | 'Set',
    difficulty: AiDifficulty = DEFAULT_AI_DIFFICULTY
): PlayerSlot[] {
    return slots.map(s => {
        if (s.slotIndex !== slotIndex) return s;
        if (type === 'AI') {
            return { slotIndex, type: 'AI', name: getPlayerDefaultName(slotIndex), difficulty };
        }
        if (type === 'Open') return { slotIndex, type: 'Open' };
        return { slotIndex, type: 'Set', name: s.name || getPlayerDefaultName(slotIndex) };
    });
}

export function setSlotDifficulty(slots: PlayerSlot[], slotIndex: number, difficulty: AiDifficulty): PlayerSlot[] {
    return slots.map(s => (s.slotIndex === slotIndex ? { ...s, difficulty } : s));
}

export function setSlot0Name(slots: PlayerSlot[], name: string): PlayerSlot[] {
    return slots.map(slot => (slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot));
}

export function allSeatsFilled(slots: PlayerSlot[]): boolean {
    return slots.length >= WEB_HOCKEY_CONSTANTS.MIN_PLAYERS && slots.every(s => s.type === 'Set' || s.type === 'AI');
}

// Compatibility shims used by older tank UI pieces still imported elsewhere
export function addOpenSlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    if (slots.length >= WEB_HOCKEY_CONSTANTS.MAX_PLAYERS) return null;
    const used = new Set(slots.map(s => s.slotIndex));
    let idx = 0;
    while (used.has(idx)) idx++;
    return [...slots, { slotIndex: idx, type: 'Open' }];
}

export function addAISlot(slots: PlayerSlot[]): PlayerSlot[] | null {
    if (slots.length >= WEB_HOCKEY_CONSTANTS.MAX_PLAYERS) return null;
    const used = new Set(slots.map(s => s.slotIndex));
    let idx = 0;
    while (used.has(idx)) idx++;
    return [
        ...slots,
        { slotIndex: idx, type: 'AI', name: getPlayerDefaultName(idx), difficulty: DEFAULT_AI_DIFFICULTY }
    ];
}

export function removeSlot(slots: PlayerSlot[], slotIndex: number): PlayerSlot[] | null {
    if (slotIndex === 0 || slots.length <= WEB_HOCKEY_CONSTANTS.MIN_PLAYERS) return null;
    return slots.filter(s => s.slotIndex !== slotIndex);
}
