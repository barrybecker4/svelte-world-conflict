/**
 * Schedule process-events near the next armada arrival instead of waiting
 * for the coarse keep-alive interval.
 */

export const ARRIVAL_PROCESS_BUFFER_MS = 50;

export function getNextArmadaArrivalDelayMs(
    armadas: ReadonlyArray<{ arrivalTime: number }>,
    now: number = Date.now(),
    bufferMs: number = ARRIVAL_PROCESS_BUFFER_MS
): number | null {
    if (armadas.length === 0) {
        return null;
    }

    const nextArrival = Math.min(...armadas.map(armada => armada.arrivalTime));
    return Math.max(0, nextArrival + bufferMs - now);
}
