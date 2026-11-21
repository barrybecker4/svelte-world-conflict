import { describe, expect, it } from 'vitest';
import { isDiagnosticsToggleKey } from './diagnosticsKey';
import { keysToShipControl } from './keysToShipControl';

describe('isDiagnosticsToggleKey', () => {
    it('toggles on backquote only', () => {
        expect(isDiagnosticsToggleKey({ code: 'Backquote', repeat: false })).toBe(true);
        expect(isDiagnosticsToggleKey({ code: 'KeyD', repeat: false })).toBe(false);
    });

    it('ignores auto-repeat so holding the key does not flicker the overlay', () => {
        expect(isDiagnosticsToggleKey({ code: 'Backquote', repeat: true })).toBe(false);
    });

    it('is not a ship control key', () => {
        expect(keysToShipControl(new Set(['`']))).toEqual(keysToShipControl(new Set()));
    });
});
