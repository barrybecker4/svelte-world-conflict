/**
 * When adapters pass `autoStartHint`, that hint is rendered as its own line.
 * Do not also append the default auto-start sentence in the primary status text.
 */
export function shouldShowDefaultAutoStartSentence(autoStartHint?: string): boolean {
    return !autoStartHint;
}
