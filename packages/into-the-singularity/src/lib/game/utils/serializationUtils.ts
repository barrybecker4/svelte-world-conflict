// Serialization utility functions for Map/Object conversion

/**
 * Convert a Map to a plain object for JSON serialization
 */
export function mapToObject<K extends string | number, V>(
    map: Map<K, V>
): Record<string, V> {
    return Object.fromEntries(map);
}

/**
 * Convert a plain object to a Map
 * Throws error if conversion fails (fail fast approach)
 */
export function objectToMap<K extends string | number, V>(
    obj: Record<string, V> | Map<K, V> | undefined | null
): Map<K, V> {
    if (obj instanceof Map) {
        return obj;
    }
    if (typeof obj === 'object' && obj !== null) {
        return new Map(Object.entries(obj) as Array<[K, V]>);
    }
    throw new Error(`Cannot convert to Map: ${typeof obj}`);
}

/**
 * Deserialize a Date from various formats
 * Throws error if conversion fails (fail fast approach)
 */
export function deserializeDate(date: Date | string | undefined): Date {
    if (date instanceof Date) {
        return date;
    }
    if (typeof date === 'string') {
        const parsed = new Date(date);
        if (isNaN(parsed.getTime())) {
            throw new Error(`Invalid date string: ${date}`);
        }
        return parsed;
    }
    throw new Error('Date is required but was undefined');
}
