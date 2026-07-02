import type { ShipControl } from '$lib/game/entities/gameTypes';
import type { RotateDirection, ShiftEnergyDirection } from '$lib/game/actions/types';

export function keysToShipControl(keys: ReadonlySet<string>): ShipControl {
    let rotate: RotateDirection = 'straight';
    if (keys.has('a')) rotate = 'left';
    else if (keys.has('d')) rotate = 'right';

    return {
        rotate,
        thrust: keys.has('s'),
        cloak: keys.has('w'),
        shiftEnergy: keys.has('z') ? 'toWeapon' : keys.has('c') ? 'toShield' : 'none'
    };
}

export function keysFirePhaser(keys: ReadonlySet<string>): boolean {
    return keys.has('q');
}

export function keysFirePhoton(keys: ReadonlySet<string>): boolean {
    return keys.has('e');
}

export function keysHyperspace(keys: ReadonlySet<string>): boolean {
    return keys.has('x');
}
