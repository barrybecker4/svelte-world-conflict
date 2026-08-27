import type { SplashAction } from '$lib/game/actions/types';
import type { SplashState } from '$lib/game/entities/gameTypes';
import { simulateHostTick, paintOnHost } from '$lib/game/simulation/tick';
import { applyPaintToOccupancyState } from '$lib/game/simulation/paintOccupancy';
import { clearHostSim, getHostSim } from '$lib/game/simulation/simHost';
import { forfeitWinners, resolveWinners } from '$lib/game/simulation/winCondition';
import { adoptTickSnapshot } from '$lib/game/actions/adoptTickSnapshot';

function clearAllPaintIndicators(state: SplashState): void {
    for (const seat of state.seats) {
        if (!seat.paintIndicator) {
            seat.paintIndicator = { cell: 0, mode: seat.paintMode, active: false };
        } else {
            seat.paintIndicator.active = false;
        }
    }
}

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
                if (state.phase === 'finished') clearHostSim(state);
                return;
            }
            simulateHostTick(state, Date.now());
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
        case 'setPaintIndicator': {
            const seat = state.seats.find(s => s.slotIndex === action.slotIndex);
            if (!seat) return;
            seat.paintIndicator = {
                cell: action.cell,
                mode: action.mode,
                active: action.active
            };
            return;
        }
        case 'resign': {
            state.phase = 'finished';
            state.winnerSlotIndices = forfeitWinners(state, action.slotIndex);
            clearAllPaintIndicators(state);
            clearHostSim(state);
            return;
        }
        case 'idleTimeout': {
            state.phase = 'finished';
            state.winnerSlotIndices = resolveWinners(state);
            clearAllPaintIndicators(state);
            clearHostSim(state);
            return;
        }
    }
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
        paintIndicators: state.players.map(p => {
            const seat = state.seats.find(s => s.slotIndex === p.slotIndex);
            return (
                seat?.paintIndicator ?? {
                    cell: 0,
                    mode: 'build' as const,
                    active: false
                }
            );
        }),
        phase: state.phase,
        matchStartedAt: state.matchStartedAt,
        matchEndsAt: state.matchEndsAt,
        winnerSlotIndices: state.winnerSlotIndices,
        sfxEvents: state.sfxEvents.length ? state.sfxEvents.map(e => ({ ...e })) : []
    };
}
