/** Backquote (`) toggles the diagnostics overlay; it is not bound to any ship control. */
export function isDiagnosticsToggleKey(e: Pick<KeyboardEvent, 'code' | 'repeat'>): boolean {
    return e.code === 'Backquote' && !e.repeat;
}
