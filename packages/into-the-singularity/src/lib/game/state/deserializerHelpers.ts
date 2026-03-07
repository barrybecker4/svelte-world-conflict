import { deserializeDate } from '$lib/game/utils/serializationUtils';

export function readOptionalNumber(
    raw: Record<string, unknown>,
    key: string,
    defaultValue: number
): number {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    return defaultValue;
}

export function readOptionalNumberOrUndefined(
    raw: Record<string, unknown>,
    key: string
): number | undefined {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    return undefined;
}

export function deserializeOptionalDate(value: unknown): Date | undefined {
    if (!value) return undefined;
    return deserializeDate(value as string | Date);
}

export function readOptionalRecordString(
    raw: Record<string, unknown>,
    key: string
): Record<string, string> {
    const value = raw[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
        return value as Record<string, string>;
    }
    return {};
}

export function readOptionalRecordNumber(
    raw: Record<string, unknown>,
    key: string
): Record<string, number> | undefined {
    const value = raw[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
        return value as Record<string, number>;
    }
    return undefined;
}

export function validateAssetPricesBitcoin(
    assetPrices: Record<string, unknown> | null
): number {
    if (assetPrices == null) return 0;
    const btc = assetPrices.bitcoin;
    if (btc == null || typeof btc !== 'number' || btc <= 0 || !Number.isFinite(btc)) {
        throw new Error(
            `Invalid persisted state: assetPrices.bitcoin must be a positive number (got ${btc}). ` +
                'Refusing to load state with missing or invalid Bitcoin price.'
        );
    }
    return btc;
}
