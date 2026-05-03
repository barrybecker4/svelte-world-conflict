import { clampTimeRate } from '$lib/composables/timeRateHelpers';
import { DEFAULT_MAX_TIME_RATE } from '$lib/game/constants';

export function parseTimeRateValue(value: string, maxRate: number = DEFAULT_MAX_TIME_RATE): number | null {
    const parsedValue = Number.parseFloat(value);
    if (!Number.isFinite(parsedValue)) return null;
    return clampTimeRate(parsedValue, maxRate);
}
