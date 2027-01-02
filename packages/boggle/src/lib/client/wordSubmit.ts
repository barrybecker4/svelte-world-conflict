/** Format a failed add-word so the player knows which word was lost. */
export function formatWordSubmitError(word: string, message: string): string {
    const trimmed = word.trim();
    const detail = message.trim() || 'Please retry.';
    if (!trimmed) return detail;
    return `Could not save "${trimmed.toUpperCase()}": ${detail}`;
}

/** Restore a failed word into the draft when the player has not typed something new. */
export function restoreDraftAfterFailedSubmit(currentDraft: string, failedWord: string): string {
    return currentDraft.trim() ? currentDraft : failedWord;
}

/**
 * Serialize async tasks so rapid Enter presses do not race the same player's
 * add-word requests against each other.
 */
export function createSerialAsyncQueue() {
    let chain: Promise<unknown> = Promise.resolve();

    return function enqueue<T>(task: () => Promise<T>): Promise<T> {
        const run = chain.then(task, task);
        chain = run.then(
            () => undefined,
            () => undefined
        );
        return run;
    };
}
