import type { TankControl } from '#lib/game/entities/gameTypes.js';
import type { SteerDirection, ThrustDirection } from '#lib/game/actions/types.js';

export function keysToTankControl(keys: ReadonlySet<string>): TankControl {
    let steer: SteerDirection = 'straight';
    if (keys.has('arrowleft') || keys.has('a')) steer = 'left';
    else if (keys.has('arrowright') || keys.has('d')) steer = 'right';

    let thrust: ThrustDirection = 'parked';
    if (keys.has('arrowup') || keys.has('w')) thrust = 'forwards';
    else if (keys.has('arrowdown') || keys.has('s')) thrust = 'backwards';

    return { steer, thrust };
}

export function keysFirePressed(keys: ReadonlySet<string>): boolean {
    return keys.has(' ');
}
