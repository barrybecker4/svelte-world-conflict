/** Occupancy grid, flow queries, collide, and overflow helpers. */

export {
    canPaintCell,
    cellIndex,
    createEmptyOccupancy,
    holeCentersForColors,
    isHoleMouth,
    isInBounds,
    isInGutter,
    isSolid,
    isSpigotMouth,
    occupancyBlocksSegment,
    packOccupancyBase64,
    unpackOccupancyBase64
} from './grid';

export { OccupancyFlow, SEEPAGE_MIN_ROW, type GutterSide, type OccupancyFlowParams } from './flow';
export {
    collideParticleWithOccupancy,
    type OccupancyCollideParams,
    type OccupancyCollideSoA
} from './collide';
export { applyOverflowAndSeepage, type OverflowSeepageParams } from './overflowSeepage';
export { overflowSpillDir, type OccupancyLookup } from './overflowSpill';
