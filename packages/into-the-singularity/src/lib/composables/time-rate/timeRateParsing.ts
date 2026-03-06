import { clampTimeRate } from '$lib/composables/timeRateHelpers';

export function parseTimeRateValue(value: string): number | null {
    const parsedValue = Number.parseFloat(value);
    if (!Number.isFinite(parsedValue)) return null;
    return clampTimeRate(parsedValue);
}
