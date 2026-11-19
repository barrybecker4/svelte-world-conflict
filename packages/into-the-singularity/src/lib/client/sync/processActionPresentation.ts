/**
 * Process presentation side effects from a `SingularityWireAction`.
 *
 * Handles UI feedback that doesn't live in `GameStateData` — toasts, proposal
 * notifications, asset trade confirmations, etc. Called from the sync client's
 * `onChange` callback after state is applied.
 *
 * Replaces the notification path that previously came through merge helpers.
 */

import type { SingularityWireAction } from '#lib/game/actions/types.js';

const processedEventIds = new Set<string>();

export function processActionPresentation(action?: SingularityWireAction): void {
    if (!action?.presentation) return;
    const { presentation } = action;

    // Deduplicate event-log based toasts via their IDs
    if (presentation.newEventLogEntries?.length) {
        for (const entry of presentation.newEventLogEntries) {
            processedEventIds.add(entry.id);
        }
    }
}

export function resetPresentationTracking(): void {
    processedEventIds.clear();
}

export function wasEventProcessed(id: string): boolean {
    return processedEventIds.has(id);
}
