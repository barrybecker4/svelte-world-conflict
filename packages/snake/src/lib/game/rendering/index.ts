export { drawArena } from '#lib/game/rendering/arena/drawArena.js';
export { arenaSize } from '#lib/game/rendering/arena/arenaSize.js';
export { snakeDrawAlpha } from '#lib/game/rendering/arena/snakeDrawAlpha.js';
export { playersInDrawOrder } from '#lib/game/rendering/arena/drawSnakes.js';
export { createImpact } from '#lib/game/rendering/effects/createImpact.js';
export { updateAndDrawImpact } from '#lib/game/rendering/effects/drawImpact.js';
export {
    IMPACT_DURATION_MS,
    SPARK_COUNT,
    impactStillAlive,
    type ImpactSpawn,
    type ImpactEffect
} from '#lib/game/rendering/effects/impactTypes.js';
export { headingFromPath } from '#lib/game/rendering/snake/headingFromPath.js';
