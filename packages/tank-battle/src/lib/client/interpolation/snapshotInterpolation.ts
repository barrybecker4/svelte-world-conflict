import type { BulletState, TankBattleState, TankInput } from '$lib/game/entities/gameTypes';

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

export function lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return a + diff * t;
}

function lerpBullets(
    bulletsA: BulletState[],
    bulletsB: BulletState[],
    t: number
): BulletState[] {
    const indexA = new Map<string, BulletState>();
    for (const b of bulletsA) indexA.set(b.id, b);

    return bulletsB.map(bB => {
        const bA = indexA.get(bB.id);
        if (!bA) return { ...bB };
        return {
            ...bB,
            x: lerp(bA.x, bB.x, t),
            y: lerp(bA.y, bB.y, t)
        };
    });
}

/** Lerp positions/angles between two snapshots. Non-positional fields come from b (latest). */
export function lerpTankBattleState(
    a: TankBattleState,
    b: TankBattleState,
    t: number
): TankBattleState {
    const tanks = { ...b.tanks };
    for (const [slotStr, tankB] of Object.entries(b.tanks)) {
        const slot = Number(slotStr);
        const tankA = a.tanks[slot];
        if (!tankA || !tankB.alive) {
            tanks[slot] = { ...tankB };
            continue;
        }
        tanks[slot] = {
            ...tankB,
            x: lerp(tankA.x, tankB.x, t),
            y: lerp(tankA.y, tankB.y, t),
            angle: lerpAngle(tankA.angle, tankB.angle, t),
            vx: lerp(tankA.vx, tankB.vx, t),
            vy: lerp(tankA.vy, tankB.vy, t)
        };
    }

    return {
        ...b,
        tanks,
        bullets: lerpBullets(a.bullets, b.bullets, t)
    };
}

/**
 * Applies a cosmetic-only visual offset to the local tank in the direction of held thrust input.
 * Does not affect game logic — purely a rendering hint so the tank feels responsive.
 */
export function applyCosmeticOffset(
    state: TankBattleState,
    slotIndex: number,
    input: TankInput,
    offsetPx: number
): TankBattleState {
    const tank = state.tanks[slotIndex];
    if (!tank?.alive) return state;

    let magnitude = 0;
    if (input.thrustForward) magnitude += offsetPx;
    if (input.thrustReverse) magnitude -= offsetPx;
    if (magnitude === 0) return state;

    return {
        ...state,
        tanks: {
            ...state.tanks,
            [slotIndex]: {
                ...tank,
                x: tank.x + Math.cos(tank.angle) * magnitude,
                y: tank.y + Math.sin(tank.angle) * magnitude
            }
        }
    };
}
