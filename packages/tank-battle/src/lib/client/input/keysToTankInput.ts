import type { TankInput } from '$lib/game/entities/gameTypes';

export function keysToTankInput(keys: ReadonlySet<string>): TankInput {
    return {
        rotateLeft: keys.has('arrowleft') || keys.has('a'),
        rotateRight: keys.has('arrowright') || keys.has('d'),
        thrustForward: keys.has('arrowup') || keys.has('w'),
        thrustReverse: keys.has('arrowdown') || keys.has('s'),
        fire: keys.has(' ')
    };
}
