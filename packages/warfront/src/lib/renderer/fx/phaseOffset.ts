import { hashString } from '#lib/renderer/helpers/renderHelpers.js';

/** Deterministic 0…2π phase from an entity id (cosmetic animation seed). */
export function phaseOffset(id: string): number {
    return ((hashString(id) % 1000) / 1000) * Math.PI * 2;
}
