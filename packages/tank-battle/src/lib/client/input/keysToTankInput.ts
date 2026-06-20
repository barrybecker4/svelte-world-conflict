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

/** Lists which TankInput fields differ between two states, e.g. ["thrustForward: false -> true"]. */
export function describeTankInputChange(prev: TankInput, next: TankInput): string[] {
    const changes: string[] = [];
    for (const key of Object.keys(next) as Array<keyof TankInput>) {
        if (prev[key] !== next[key]) {
            changes.push(`${key}: ${prev[key]} -> ${next[key]}`);
        }
    }
    return changes;
}
