import type { ColorIndex } from '#lib/game/types.js';

export function setColorAtSlot(
    value: (ColorIndex | null)[],
    positions: number,
    slot: number,
    color: ColorIndex
): (ColorIndex | null)[] {
    return Array.from({ length: positions }, (_, i) => (i === slot ? color : (value[i] ?? null)));
}
