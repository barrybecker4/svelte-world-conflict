import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';

export interface BulletTrailGeometry {
    tipX: number;
    tipY: number;
    tailX: number;
    tailY: number;
    length: number;
}

/**
 * How many sim travel steps the bullet has taken.
 * Spawn tick sets age to 1 without moving (muzzle hold), so travel starts at age 2.
 */
export function bulletTravelTicks(age: number): number {
    return Math.max(0, age - 1);
}

/**
 * Estimate muzzle from the authoritative pose and age (pre-ricochet).
 * Used to clamp the trail so it never extends behind the barrel.
 */
export function estimateMuzzlePosition(
    authX: number,
    authY: number,
    vx: number,
    vy: number,
    age: number
): { x: number; y: number } {
    const ticks = bulletTravelTicks(age);
    return {
        x: authX - vx * ticks,
        y: authY - vy * ticks
    };
}

/** Max trail length given distance from muzzle and how long the shot has been traveling. */
export function clampTrailLength(distanceFromMuzzle: number, age: number): number {
    const { BULLET_TRAIL_MAX_PX, BULLET_TRAIL_EARLY_TRAVEL_TICKS, BULLET_TRAIL_EARLY_SCALE } =
        TANK_BATTLE_CONSTANTS;

    let length = Math.min(BULLET_TRAIL_MAX_PX, Math.max(0, distanceFromMuzzle));
    const travel = bulletTravelTicks(age);
    if (travel < BULLET_TRAIL_EARLY_TRAVEL_TICKS) {
        length *= BULLET_TRAIL_EARLY_SCALE;
    }
    return length;
}

/** Compute tip→tail segment for a velocity-aligned motion streak. */
export function bulletTrailGeometry(
    x: number,
    y: number,
    vx: number,
    vy: number,
    /** Max trail length in px; typically distance from muzzle to tip so far. */
    maxLengthFromMuzzle?: number
): BulletTrailGeometry | null {
    const speed = Math.hypot(vx, vy);
    if (!(speed > 1e-6)) return null;

    const {
        BULLET_TRAIL_TICK_FRACTION,
        BULLET_TRAIL_MIN_PX,
        BULLET_TRAIL_MAX_PX
    } = TANK_BATTLE_CONSTANTS;

    // When we know distance from the muzzle, grow the streak with travel (capped)
    // so long flights stay visible — and never extend behind the barrel.
    let length =
        maxLengthFromMuzzle != null
            ? Math.min(BULLET_TRAIL_MAX_PX, Math.max(0, maxLengthFromMuzzle))
            : Math.min(
                  BULLET_TRAIL_MAX_PX,
                  Math.max(BULLET_TRAIL_MIN_PX, speed * BULLET_TRAIL_TICK_FRACTION)
              );

    if (length < 0.5) return null;

    const ux = vx / speed;
    const uy = vy / speed;

    return {
        tipX: x,
        tipY: y,
        tailX: x - ux * length,
        tailY: y - uy * length,
        length
    };
}

/** Draw a neon bullet with a fading motion streak opposite its velocity. */
export function drawBullet(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    vx: number,
    vy: number,
    options?: { authX?: number; authY?: number; age?: number }
): void {
    const r = TANK_BATTLE_CONSTANTS.BULLET_DRAW_RADIUS;

    let maxFromMuzzle: number | undefined;
    if (options?.authX != null && options?.authY != null && options.age != null) {
        const muzzle = estimateMuzzlePosition(
            options.authX,
            options.authY,
            vx,
            vy,
            options.age
        );
        const distance = Math.hypot(x - muzzle.x, y - muzzle.y);
        maxFromMuzzle = clampTrailLength(distance, options.age);
    }

    const trail = bulletTrailGeometry(x, y, vx, vy, maxFromMuzzle);

    if (trail) {
        const gradient = ctx.createLinearGradient(trail.tailX, trail.tailY, trail.tipX, trail.tipY);
        gradient.addColorStop(0, 'rgba(254, 240, 138, 0)');
        gradient.addColorStop(0.55, 'rgba(250, 204, 21, 0.2)');
        gradient.addColorStop(0.9, 'rgba(254, 240, 138, 0.75)');
        gradient.addColorStop(1, 'rgba(254, 240, 138, 1)');

        ctx.save();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = r * 1.35;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.moveTo(trail.tailX, trail.tailY);
        ctx.lineTo(trail.tipX, trail.tipY);
        ctx.stroke();
        ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 3;
    ctx.fill();
    ctx.shadowBlur = 0;
}
