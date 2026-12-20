import type { TickRoomIdleTimeout } from 'multiplayer-framework/worker/tickRoomHost';
import type { TankBattleAction } from '#lib/game/actions/types.js';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';

/** Presence-only idle policy: warn, then resign the silent seat (not the whole match). */
export const tankBattleIdleTimeout: TickRoomIdleTimeout<TankBattleState, TankBattleAction> = {
    // Presence only: camping / cover sends no steer/thrust/fire edges.
    // Absent seats resign individually (not whole match).
    presenceMs: TANK_BATTLE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
    presenceWarnMs: TANK_BATTLE_CONSTANTS.IDLE_PRESENCE_WARN_MS,
    absentHumanPolicy: 'resignAbsent',
    getPlayerSlots: state => state.players.map(p => p.slotIndex),
    isPresenceHuman(state, slotIndex) {
        const player = state.players.find(p => p.slotIndex === slotIndex);
        if (!player || player.isAI) return false;
        return !!state.tanks[slotIndex]?.alive;
    },
    isActionableHuman(state, slotIndex) {
        const player = state.players.find(p => p.slotIndex === slotIndex);
        if (!player || player.isAI || state.phase !== 'playing') return false;
        return !!state.tanks[slotIndex]?.alive;
    },
    isActionIdlePhase: state => state.phase === 'playing',
    createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
};
