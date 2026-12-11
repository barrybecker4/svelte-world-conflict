import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionLabelTracker, OFFLINE_GRACE_MS, type ConnectionLabel } from './connectionLabel';

describe('ConnectionLabelTracker', () => {
    let labels: ConnectionLabel[];
    let tracker: ConnectionLabelTracker;

    beforeEach(() => {
        vi.useFakeTimers();
        labels = [];
        tracker = new ConnectionLabelTracker(label => labels.push(label));
    });

    afterEach(() => {
        tracker.destroy();
        vi.useRealTimers();
    });

    it('stays connecting until the first open, even through early down events', () => {
        tracker.setConnected(false);
        vi.advanceTimersByTime(OFFLINE_GRACE_MS * 2);
        expect(labels).toEqual([]);
        tracker.setConnected(true);
        expect(labels).toEqual(['live']);
    });

    it('does not flicker on a brief blip', () => {
        tracker.setConnected(true);
        tracker.setConnected(false);
        expect(labels).toEqual(['live', 'reconnecting']);
        vi.advanceTimersByTime(OFFLINE_GRACE_MS - 1);
        tracker.setConnected(true);
        vi.advanceTimersByTime(OFFLINE_GRACE_MS);
        expect(labels).toEqual(['live', 'reconnecting', 'live']);
    });

    it('shows offline after a sustained disconnect, then live on recovery', () => {
        tracker.setConnected(true);
        tracker.setConnected(false);
        tracker.setConnected(false);
        vi.advanceTimersByTime(OFFLINE_GRACE_MS);
        expect(labels).toEqual(['live', 'reconnecting', 'offline']);
        tracker.setConnected(true);
        expect(labels).toEqual(['live', 'reconnecting', 'offline', 'live']);
    });

    it('shows offline immediately on a room error', () => {
        tracker.setFailed();
        expect(labels).toEqual(['offline']);
    });
});
