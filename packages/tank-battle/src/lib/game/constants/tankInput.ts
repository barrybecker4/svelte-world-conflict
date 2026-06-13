import type { TankInput } from '$lib/game/entities/gameTypes';

export const NEUTRAL_TANK_INPUT: TankInput = {
    rotateLeft: false,
    rotateRight: false,
    thrustForward: false,
    thrustReverse: false,
    fire: false
};

export function isNeutralTankInput(input: TankInput): boolean {
    return (
        !input.rotateLeft &&
        !input.rotateRight &&
        !input.thrustForward &&
        !input.thrustReverse &&
        !input.fire
    );
}
