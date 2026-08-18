import type { SplashAction } from '$lib/game/actions/types';
import type { SplashState } from '$lib/game/entities/gameTypes';

type TickFrameAction = Extract<SplashAction, { type: 'tickFrame' }>;

/** Room clients: adopt host soup snapshot. No local countdown clock. */
export function adoptTickSnapshot(state: SplashState, action: TickFrameAction): void {
    if (action.phase) {
        state.phase = action.phase;
    }

    if (action.soupB64 != null) {
        state.fluid = {
            soupB64: action.soupB64,
            occupancyB64: action.occupancyB64 ?? state.fluid.occupancyB64,
            particleCount: action.particleCount ?? state.fluid.particleCount
        };
    }

    if (action.stealByColor) {
        if (action.stealByColor.length < state.players.length) {
            throw new Error(
                `stealByColor length ${action.stealByColor.length} < players ${state.players.length}`
            );
        }
        if (
            action.ownDrainedByColor &&
            action.ownDrainedByColor.length < state.players.length
        ) {
            throw new Error(
                `ownDrainedByColor length ${action.ownDrainedByColor.length} < players ${state.players.length}`
            );
        }
        for (let i = 0; i < state.players.length; i++) {
            const p = state.players[i];
            if (!p) continue;
            const steal = action.stealByColor[i];
            if (steal === undefined) {
                throw new Error(`stealByColor missing index ${i}`);
            }
            p.stealVolume = steal;
            if (action.ownDrainedByColor) {
                const own = action.ownDrainedByColor[i];
                if (own === undefined) {
                    throw new Error(`ownDrainedByColor missing index ${i}`);
                }
                p.ownDrained = own;
            }
        }
    }

    if (action.powerBySlot) {
        for (const seat of state.seats) {
            const idx = state.players.findIndex(p => p.slotIndex === seat.slotIndex);
            if (idx >= 0 && action.powerBySlot[idx] != null) {
                seat.power = action.powerBySlot[idx]!;
            }
        }
    }

    if (action.winnerSlotIndices) {
        state.winnerSlotIndices = action.winnerSlotIndices;
    }

    state.tick += 1;
}
