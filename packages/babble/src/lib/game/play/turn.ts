import type { GameRecord } from '../types';

export function namedSlots(game: GameRecord): number[] {
    return game.players
        .filter(p => p.name.trim())
        .map(p => (typeof p.slotIndex === 'number' ? p.slotIndex : Number(p.slotIndex)))
        .filter(s => Number.isInteger(s) && s >= 0);
}

export function nextTurnSlot(game: GameRecord, fromSlot: number): number {
    const slots = namedSlots(game).sort((a, b) => a - b);
    if (slots.length === 0) return fromSlot;
    const idx = slots.indexOf(fromSlot);
    return slots[(idx + 1) % slots.length];
}

export function armTurnTimer(game: GameRecord, now: number): void {
    const b = game.babble;
    if (b.playMode !== 'turn' || b.turnSeconds == null) {
        b.turnEndsAt = null;
        return;
    }
    b.turnEndsAt = now + b.turnSeconds * 1000;
}
