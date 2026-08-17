import type { SplashAction } from '$lib/game/actions/types';
import type { SplashState } from '$lib/game/entities/gameTypes';
import { simulateHostTick, paintOnHost } from '$lib/game/simulation/tick';
import { applyPaintToOccupancyState, getHostSim } from '$lib/game/simulation/simHost';
import { resolveWinners } from '$lib/game/simulation/winCondition';

/**
 * Host / local: tickFrame without soup → run MPM.
 * Room clients: tickFrame with soupB64 → adopt snapshot (no MPM).
 */
export function reduceSplash(state: SplashState, action: SplashAction): void {
    state.actionSeq += 1;

    switch (action.type) {
        case 'tickFrame': {
            if (action.soupB64 != null) {
                adoptTickSnapshot(state, action);
                return;
            }
            const now = Date.now();
            simulateHostTick(state, now);
            return;
        }
        case 'paint': {
            if (getHostSim(state)) {
                paintOnHost(state, action.slotIndex, action.mode, action.cells);
            } else {
                applyPaintToOccupancyState(
                    state,
                    action.slotIndex,
                    action.mode,
                    action.cells
                );
            }
            return;
        }
        case 'setPaintMode': {
            const seat = state.seats.find(s => s.slotIndex === action.slotIndex);
            if (seat) seat.paintMode = action.mode;
            return;
        }
        case 'resign': {
            state.phase = 'finished';
            state.winnerSlotIndices = resolveWinners(state).filter(
                i => i !== action.slotIndex
            );
            if (state.winnerSlotIndices.length === 0) {
                state.winnerSlotIndices = resolveWinners(state);
            }
            return;
        }
        case 'idleTimeout': {
            state.phase = 'finished';
            state.winnerSlotIndices = resolveWinners(state);
            return;
        }
    }
}

function adoptTickSnapshot(
    state: SplashState,
    action: Extract<SplashAction, { type: 'tickFrame' }>
): void {
    if (action.phase) {
        state.phase = action.phase;
    } else if (state.phase === 'countdown') {
        const now = Date.now();
        if (state.countdownEndsAt != null && now >= state.countdownEndsAt) {
            state.phase = 'playing';
            state.matchStartedAt = now;
            state.matchEndsAt = now + state.settings.matchMinutes * 60_000;
        }
    }

    if (action.soupB64) {
        state.fluid = {
            soupB64: action.soupB64,
            occupancyB64: action.occupancyB64 ?? state.fluid.occupancyB64,
            particleCount: action.particleCount ?? state.fluid.particleCount
        };
    }

    if (action.stealByColor) {
        for (let i = 0; i < state.players.length; i++) {
            const p = state.players[i];
            if (!p) continue;
            p.stealVolume = action.stealByColor[i] ?? p.stealVolume;
            p.ownDrained = action.ownDrainedByColor?.[i] ?? p.ownDrained;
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

/** Attach packed fluid + scores to an outbound tickFrame after host reduce. */
export function decorateSplashTickAction(
    state: SplashState,
    action: SplashAction
): SplashAction {
    if (action.type !== 'tickFrame') return action;
    return {
        type: 'tickFrame',
        soupB64: state.fluid.soupB64,
        occupancyB64: state.fluid.occupancyB64,
        particleCount: state.fluid.particleCount,
        stealByColor: state.players.map(p => p.stealVolume),
        ownDrainedByColor: state.players.map(p => p.ownDrained),
        powerBySlot: state.players.map(p => {
            const seat = state.seats.find(s => s.slotIndex === p.slotIndex);
            return seat?.power ?? 0;
        }),
        phase: state.phase,
        winnerSlotIndices: state.winnerSlotIndices
    };
}
