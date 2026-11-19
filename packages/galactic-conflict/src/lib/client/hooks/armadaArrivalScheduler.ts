/**
 * Schedule process-events near the next armada processable time instead of
 * waiting for the coarse keep-alive interval.
 *
 * Processable time is max(arrivalTime, departureTime + MIN_ARMADA_TRAVEL_TIME_MS)
 * so the wakeup is never earlier than GameLoop will accept the arrival.
 */

import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';

export const ARRIVAL_PROCESS_BUFFER_MS = 50;

export type SchedulableArmada = {
    arrivalTime: number;
    departureTime: number;
};

/** Earliest time GameLoop will resolve this armada's arrival. */
export function getArmadaProcessableAt(
    armada: SchedulableArmada,
    minTravelMs: number = GALACTIC_CONSTANTS.MIN_ARMADA_TRAVEL_TIME_MS
): number {
    return Math.max(armada.arrivalTime, armada.departureTime + minTravelMs);
}

export function getNextArmadaArrivalDelayMs(
    armadas: ReadonlyArray<SchedulableArmada>,
    now: number = Date.now(),
    bufferMs: number = ARRIVAL_PROCESS_BUFFER_MS
): number | null {
    if (armadas.length === 0) {
        return null;
    }

    const nextProcessable = Math.min(...armadas.map(armada => getArmadaProcessableAt(armada)));
    return Math.max(0, nextProcessable + bufferMs - now);
}
