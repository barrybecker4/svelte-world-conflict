import type { GamePhase } from '#lib/game/constants/gameConstants.js';

/** True when the local player may issue match commands. */
export function playerCanCommand(
    phase: GamePhase,
    localSlotIndex: number | null,
    hasResigned: boolean,
    isSpectating: boolean
): boolean {
    return phase === 'playing' && localSlotIndex !== null && !hasResigned && !isSpectating;
}
