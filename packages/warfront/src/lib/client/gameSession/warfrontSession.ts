import { WARFRONT_CONSTANTS, type GamePhase } from '$lib/game/constants/gameConstants';
import type { WarfrontState } from '$lib/game/entities/gameTypes';

export {
    computeStateUpdateEffects,
    isLocalBuildHumActive,
    type StateUpdateEffects
} from '$lib/client/gameSession/stateUpdateEffects';

export function isPlayerSpectating(localSlotIndex: number | null, state: WarfrontState): boolean {
    if (localSlotIndex === null) return false;
    const player = state.players.find(p => p.slotIndex === localSlotIndex);
    return player !== undefined && player.eliminated;
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / WARFRONT_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}
