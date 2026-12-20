/** Default npm hint used only when callers omit `instructions` on a local host. */
export const DEFAULT_WEBSOCKET_DEV_INSTRUCTIONS =
    'To start the WebSocket worker, run in a separate terminal:\nnpm run dev:websocket\nThen refresh this page.';

/**
 * Resolve ConnectionError instruction text.
 * - Explicit `instructions` (including `''`) always wins.
 * - When omitted, inject npm defaults only for local development.
 */
export function resolveConnectionErrorInstructions(instructions: string | undefined, isLocalDev: boolean): string {
    if (instructions !== undefined) return instructions;
    return isLocalDev ? DEFAULT_WEBSOCKET_DEV_INSTRUCTIONS : '';
}
