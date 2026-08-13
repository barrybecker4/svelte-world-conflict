export { drawArena } from '$lib/game/rendering/arena/drawArena';
export { arenaSize } from '$lib/game/rendering/arena/arenaSize';
export { snakeDrawAlpha } from '$lib/game/rendering/arena/snakeDrawAlpha';
export { playersInDrawOrder } from '$lib/game/rendering/arena/drawSnakes';
export { createImpact } from '$lib/game/rendering/effects/createImpact';
export { updateAndDrawImpact } from '$lib/game/rendering/effects/drawImpact';
export {
    IMPACT_DURATION_MS,
    SPARK_COUNT,
    impactStillAlive,
    type ImpactSpawn,
    type ImpactEffect
} from '$lib/game/rendering/effects/impactTypes';
export { headingFromPath } from '$lib/game/rendering/snake/headingFromPath';
