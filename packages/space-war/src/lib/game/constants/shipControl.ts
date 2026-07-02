import type { ShipControl } from '$lib/game/entities/gameTypes';

export const NEUTRAL_SHIP_CONTROL: ShipControl = {
    rotate: 'straight',
    thrust: false,
    cloak: false,
    shiftEnergy: 'none'
};
