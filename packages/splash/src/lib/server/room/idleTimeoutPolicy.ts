import type { TickRoomIdleTimeout } from 'multiplayer-framework/worker/tickRoomHost';
import type { SplashAction } from '#lib/game/actions/types.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { isSeatActive } from '#lib/game/simulation/elimination.js';

/** Presence-only idle policy: warn, then resign the silent seat (not the whole match). */
export const splashIdleTimeout: TickRoomIdleTimeout<SplashState, SplashAction> = {
    // Presence only: watching the soup without painting is valid play.
    // Absent seats resign individually (not whole match).
    presenceMs: SPLASH_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
    presenceWarnMs: SPLASH_CONSTANTS.IDLE_PRESENCE_WARN_MS,
    absentHumanPolicy: 'resignAbsent',
    getPlayerSlots: state => state.players.map(p => p.slotIndex),
    isPresenceHuman(state, slotIndex) {
        const player = state.players.find(p => p.slotIndex === slotIndex);
        if (!player || player.isAI) return false;
        return isSeatActive(state, slotIndex);
    },
    isActionableHuman(state, slotIndex) {
        const player = state.players.find(p => p.slotIndex === slotIndex);
        if (!player || player.isAI || state.phase !== 'playing') return false;
        return isSeatActive(state, slotIndex);
    },
    isActionIdlePhase: state => state.phase === 'playing',
    createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
};
