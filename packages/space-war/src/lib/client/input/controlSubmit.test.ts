import { describe, expect, it } from 'vitest';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { ShipControl } from '#lib/game/entities/gameTypes.js';
import { diffShipControl, shouldApplyControlWhileDisabled } from './controlSubmit';

/**
 * Reproduces the post-respawn "buttons dead" desync:
 * death disables input and clears keys to NEUTRAL, but if NEUTRAL is dropped
 * while disabled, lastSent stays "thrusting". After respawn, pressing thrust
 * again is a no-op edge (already true).
 */
function simulateLegacyDeathGate(args: {
    canControl: boolean;
    lastSent: ShipControl;
    incoming: ShipControl;
}): { lastSent: ShipControl; sent: ReturnType<typeof diffShipControl> } {
    // Legacy SpaceWarGame: if (!canControl) return; — drops NEUTRAL releases.
    if (!args.canControl) {
        return { lastSent: args.lastSent, sent: [] };
    }
    const sent = diffShipControl(args.lastSent, args.incoming);
    return { lastSent: { ...args.incoming }, sent };
}

function simulateFixedDeathGate(args: {
    canControl: boolean;
    lastSent: ShipControl;
    incoming: ShipControl;
}): { lastSent: ShipControl; sent: ReturnType<typeof diffShipControl> } {
    if (!args.canControl && !shouldApplyControlWhileDisabled(args.incoming)) {
        return { lastSent: args.lastSent, sent: [] };
    }
    const sent = diffShipControl(args.lastSent, args.incoming);
    return { lastSent: { ...args.incoming }, sent };
}

describe('post-respawn control edge desync', () => {
    it('legacy gate leaves lastSent thrusting so a new thrust press sends nothing', () => {
        let lastSent: ShipControl = { ...NEUTRAL_SHIP_CONTROL, thrust: true };

        // Death: InputHandler emits NEUTRAL, but legacy gate drops it.
        let step = simulateLegacyDeathGate({
            canControl: false,
            lastSent,
            incoming: NEUTRAL_SHIP_CONTROL
        });
        lastSent = step.lastSent;
        expect(lastSent.thrust).toBe(true);
        expect(step.sent).toEqual([]);

        // Respawn: user presses thrust again — no edge, no action.
        step = simulateLegacyDeathGate({
            canControl: true,
            lastSent,
            incoming: { ...NEUTRAL_SHIP_CONTROL, thrust: true }
        });
        expect(step.sent).toEqual([]);
    });

    it('fixed gate accepts NEUTRAL while disabled so thrust works after respawn', () => {
        let lastSent: ShipControl = { ...NEUTRAL_SHIP_CONTROL, thrust: true };

        let step = simulateFixedDeathGate({
            canControl: false,
            lastSent,
            incoming: NEUTRAL_SHIP_CONTROL
        });
        lastSent = step.lastSent;
        expect(lastSent.thrust).toBe(false);
        expect(step.sent).toEqual([{ type: 'thrust', thrust: false }]);

        step = simulateFixedDeathGate({
            canControl: true,
            lastSent,
            incoming: { ...NEUTRAL_SHIP_CONTROL, thrust: true }
        });
        expect(step.sent).toEqual([{ type: 'thrust', thrust: true }]);
    });
});
