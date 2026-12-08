import type { GameRecord } from './types';

/**
 * Redact private role intel for a viewer.
 * Security researcher threat notes live in schemeHealth deltas — viewers still see
 * public portfolio; AI-only research pool stays visible; seat readiness is public.
 * Strip other seats' researchPoints detail for non-self humans.
 */
export function redactGameForSlot(game: GameRecord, forSlot: number | null): GameRecord {
    if (game.status === 'PENDING') return game;
    if (forSlot === null) {
        return {
            ...game,
            qDayState: {
                ...game.qDayState,
                seats: game.qDayState.seats.map(seat => ({
                    ...seat,
                    researchPoints: 0
                }))
            }
        };
    }

    return {
        ...game,
        qDayState: {
            ...game.qDayState,
            seats: game.qDayState.seats.map(seat => {
                if (seat.slotIndex === forSlot) return seat;
                return { ...seat, researchPoints: seat.isAI ? seat.researchPoints : 0 };
            })
        }
    };
}
