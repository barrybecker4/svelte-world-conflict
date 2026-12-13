import { describe, expect, it, vi } from 'vitest';
import { createResultOverlayController } from './resultOverlay';

describe('createResultOverlayController', () => {
    it('starts allowing the overlay to show', () => {
        const overlay = createResultOverlayController();
        expect(overlay.shouldShow()).toBe(true);
        expect(overlay.dismissed).toBe(false);
    });

    it('stays closed after dismiss until a new finish', () => {
        const overlay = createResultOverlayController();
        const clearTimer = vi.fn();

        overlay.dismiss(clearTimer);

        expect(clearTimer).toHaveBeenCalledOnce();
        expect(overlay.dismissed).toBe(true);
        expect(overlay.shouldShow()).toBe(false);

        // Reconnect / late finished snapshot must not reopen.
        expect(overlay.shouldShow()).toBe(false);

        overlay.resetForNewFinish();
        expect(overlay.shouldShow()).toBe(true);
        expect(overlay.dismissed).toBe(false);
    });
});
