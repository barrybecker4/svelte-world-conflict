import type { ShipControl } from '#lib/game/entities/gameTypes.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';

export interface ControlDiffAction {
    type: 'rotate' | 'thrust' | 'cloak' | 'shiftEnergy';
    rotate?: ShipControl['rotate'];
    thrust?: boolean;
    cloak?: boolean;
    shiftEnergy?: ShipControl['shiftEnergy'];
}

/** Diff last-sent vs next control into edge-triggered actions. */
export function diffShipControl(prev: ShipControl, next: ShipControl): ControlDiffAction[] {
    const actions: ControlDiffAction[] = [];
    if (next.rotate !== prev.rotate) {
        actions.push({ type: 'rotate', rotate: next.rotate });
    }
    if (next.thrust !== prev.thrust) {
        actions.push({ type: 'thrust', thrust: next.thrust });
    }
    if (next.cloak !== prev.cloak) {
        actions.push({ type: 'cloak', cloak: next.cloak });
    }
    if (next.shiftEnergy !== prev.shiftEnergy) {
        actions.push({ type: 'shiftEnergy', shiftEnergy: next.shiftEnergy });
    }
    return actions;
}

/**
 * While the local ship cannot accept input, still allow a neutral release so
 * last-sent edge state stays aligned with the server after death/disable.
 */
export function shouldApplyControlWhileDisabled(control: ShipControl): boolean {
    return (
        control.rotate === NEUTRAL_SHIP_CONTROL.rotate &&
        control.thrust === NEUTRAL_SHIP_CONTROL.thrust &&
        control.cloak === NEUTRAL_SHIP_CONTROL.cloak &&
        control.shiftEnergy === NEUTRAL_SHIP_CONTROL.shiftEnergy
    );
}
