import type { SplashAction } from '#lib/game/actions/types.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

type TickFrameAction = Extract<SplashAction, { type: 'tickFrame' }>;

/** Room clients: adopt host soup snapshot (incl. match clock). */
export function adoptTickSnapshot(state: SplashState, action: TickFrameAction): void {
    if (action.phase) {
        state.phase = action.phase;
    }
    if (action.matchStartedAt !== undefined) {
        state.matchStartedAt = action.matchStartedAt;
    }
    if (action.matchEndsAt !== undefined) {
        state.matchEndsAt = action.matchEndsAt;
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

    if (action.paintIndicators) {
        if (action.paintIndicators.length < state.players.length) {
            throw new Error(
                `paintIndicators length ${action.paintIndicators.length} < players ${state.players.length}`
            );
        }
        for (let i = 0; i < state.players.length; i++) {
            const player = state.players[i];
            const indicator = action.paintIndicators[i];
            if (!player || !indicator) continue;
            const seat = state.seats.find(s => s.slotIndex === player.slotIndex);
            if (!seat) continue;
            seat.paintIndicator = {
                cell: indicator.cell,
                mode: indicator.mode,
                active: indicator.active
            };
        }
    }

    if (action.winnerSlotIndices) {
        state.winnerSlotIndices = action.winnerSlotIndices;
    }

    state.sfxEvents = action.sfxEvents?.length
        ? action.sfxEvents.map(e => ({ ...e }))
        : [];

    state.tick += 1;
}
