import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';

function isValidPad(index: number | undefined, padCount: number): index is number {
    return typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < padCount;
}

/** Assign lowest free pad indices to slots with missing/out-of-range spawnIndex. */
export function ensureSpawnAssignments(slots: PlayerSlot[], padCount: number): PlayerSlot[] {
    if (padCount <= 0) {
        return slots.map(s => {
            const { spawnIndex: _drop, ...rest } = s;
            return rest;
        });
    }

    const used = new Set<number>();
    const next = slots.map(s => ({ ...s }));

    for (const slot of next) {
        if (isValidPad(slot.spawnIndex, padCount) && !used.has(slot.spawnIndex)) {
            used.add(slot.spawnIndex);
        } else {
            delete slot.spawnIndex;
        }
    }

    let free = 0;
    for (const slot of next) {
        if (isValidPad(slot.spawnIndex, padCount)) continue;
        while (free < padCount && used.has(free)) free++;
        if (free >= padCount) {
            delete slot.spawnIndex;
            continue;
        }
        slot.spawnIndex = free;
        used.add(free);
        free++;
    }

    return next;
}

/** Move occupant of fromPad to toPad; swap if toPad is occupied. */
export function moveOrSwapSpawn(slots: PlayerSlot[], fromPad: number, toPad: number): PlayerSlot[] {
    if (fromPad === toPad) return slots;

    const fromSlot = slots.find(s => s.spawnIndex === fromPad);
    if (!fromSlot) return slots;

    const toSlot = slots.find(s => s.spawnIndex === toPad);
    return slots.map(s => {
        if (s.slotIndex === fromSlot.slotIndex) {
            return { ...s, spawnIndex: toPad };
        }
        if (toSlot && s.slotIndex === toSlot.slotIndex) {
            return { ...s, spawnIndex: fromPad };
        }
        return s;
    });
}

/** True when every player has a unique in-range spawnIndex. */
export function resolveManualSpawns(
    players: Array<{ slotIndex: number; spawnIndex?: number }>,
    padCount: number
): Map<number, number> | null {
    if (players.length === 0 || padCount <= 0) return null;

    const map = new Map<number, number>();
    const used = new Set<number>();

    for (const player of players) {
        const idx = player.spawnIndex;
        if (!isValidPad(idx, padCount) || used.has(idx)) return null;
        used.add(idx);
        map.set(player.slotIndex, idx);
    }

    return map;
}
