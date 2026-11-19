import type { ShipControl } from '#lib/game/entities/gameTypes.js';
import type { RotateDirection, ShiftEnergyDirection } from '#lib/game/actions/types.js';

export function keysToShipControl(keys: ReadonlySet<string>): ShipControl {
    let rotate: RotateDirection = 'straight';
    if (keys.has('a') || keys.has('arrowleft')) rotate = 'left';
    else if (keys.has('d') || keys.has('arrowright')) rotate = 'right';

    return {
        rotate,
        thrust: keys.has('s') || keys.has('arrowup'),
        cloak: keys.has('w'),
        shiftEnergy: keys.has('z') ? 'toWeapon' : keys.has('c') ? 'toShield' : 'none'
    };
}

export function keysFirePhaser(keys: ReadonlySet<string>): boolean {
    return keys.has('q') || keys.has('arrowdown');
}

export function keysFirePhoton(keys: ReadonlySet<string>): boolean {
    return keys.has('e') || keys.has(' ');
}

export function keysHyperspace(keys: ReadonlySet<string>): boolean {
    return keys.has('x') || keys.has('escape');
}
