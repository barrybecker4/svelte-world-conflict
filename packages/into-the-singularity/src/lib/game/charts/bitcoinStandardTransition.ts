import { deserializeDate } from '#lib/game/utils/serializationUtils.js';

/** Parse Bitcoin-standard transition date when present; otherwise null. Invalid strings throw (fail fast). */
export function deserializeTransitionDateIfPresent(bitcoinStandardTransitionDate?: Date | string | null): Date | null {
    if (bitcoinStandardTransitionDate == null) return null;
    return deserializeDate(bitcoinStandardTransitionDate);
}
