/**
 * Utility functions for creating property action handlers
 */

/**
 * Creates a property handler function that captures the property ID and handler function.
 * This eliminates repetitive handler creation patterns in components.
 */
export function createPropertyHandler<T extends (propertyId: number) => Promise<void> | void>(
    propertyId: number | undefined,
    handler: T | undefined
): (() => Promise<void>) | undefined {
    if (!propertyId || !handler) return undefined;
    const id = propertyId;
    const fn = handler;
    return async () => {
        const result = fn(id);
        if (result instanceof Promise) {
            await result;
        }
    };
}
