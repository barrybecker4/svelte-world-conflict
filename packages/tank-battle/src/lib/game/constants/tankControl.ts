import type { TankControl } from '#lib/game/entities/gameTypes.js';

export const NEUTRAL_STEER = 'straight' as const;
export const NEUTRAL_THRUST = 'parked' as const;

export const NEUTRAL_TANK_CONTROL: TankControl = {
    steer: NEUTRAL_STEER,
    thrust: NEUTRAL_THRUST
};

export function isNeutralControl(control: TankControl): boolean {
    return control.steer === NEUTRAL_STEER && control.thrust === NEUTRAL_THRUST;
}
