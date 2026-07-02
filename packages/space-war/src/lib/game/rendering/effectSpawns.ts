import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import { getPlayerColor } from '$lib/game/constants/playerConfigs';
import { wrappedDelta } from '$lib/game/simulation/toroidal';
import { computePhaserBeam, findShipsThatFiredPhaser } from '$lib/game/simulation/phaserBeam';
import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
import type { ImpactSpawn } from '$lib/game/rendering/drawImpact';

export interface PhaserFlashSpawn {
    slotIndex: number;
    x: number;
    y: number;
    endX: number;
    endY: number;
}

export interface PhaserVisualSpawn {
    slotIndex: number;
    flash: PhaserFlashSpawn;
    impact: ImpactSpawn | null;
}

export function buildPhaserVisual(
    state: SpaceWarState,
    slotIndex: number,
    angle?: number
): PhaserVisualSpawn | null {
    const ship = state.ships[slotIndex];
    if (!ship) return null;

    const beam = computePhaserBeam(state, ship, angle ?? ship.angle);
    return {
        slotIndex,
        flash: {
            slotIndex,
            x: beam.originX,
            y: beam.originY,
            endX: beam.endX,
            endY: beam.endY
        },
        impact:
            beam.hitX !== null && beam.hitY !== null
                ? { x: beam.hitX, y: beam.hitY, variant: 'phaser' }
                : null
    };
}

export function collectPhaserFirerVisuals(prev: SpaceWarState, next: SpaceWarState): PhaserVisualSpawn[] {
    return findShipsThatFiredPhaser(prev, next)
        .map(ship => buildPhaserVisual(next, ship.slotIndex))
        .filter((visual): visual is PhaserVisualSpawn => visual !== null);
}

export function collectNewShipExplosionSpawns(
    prev: SpaceWarState,
    next: SpaceWarState,
    seenIds: Set<string>
): ExplosionSpawn[] {
    const prevIds = new Set(prev.explosions.map(e => e.id));
    const spawns: ExplosionSpawn[] = [];

    for (const explosion of next.explosions) {
        if (prevIds.has(explosion.id) || seenIds.has(explosion.id)) continue;
        seenIds.add(explosion.id);

        let color = '#f97316';
        for (const ship of Object.values(next.ships)) {
            const { dist } = wrappedDelta(
                explosion.x,
                explosion.y,
                ship.x,
                ship.y,
                next.worldWidth,
                next.worldHeight
            );
            if (dist < 30) {
                color = getPlayerColor(ship.slotIndex);
                break;
            }
        }

        spawns.push({ x: explosion.x, y: explosion.y, color });
    }

    return spawns;
}

export function collectPhotonImpactSpawns(prev: SpaceWarState, next: SpaceWarState): ImpactSpawn[] {
    const nextPhotonIds = new Set(next.photons.map(p => p.id));
    const newExplosions = next.explosions.filter(e => !prev.explosions.some(pe => pe.id === e.id));
    const spawns: ImpactSpawn[] = [];

    for (const photon of prev.photons) {
        if (nextPhotonIds.has(photon.id)) continue;

        const causedShipDeath = newExplosions.some(e => {
            const { dist } = wrappedDelta(
                photon.x,
                photon.y,
                e.x,
                e.y,
                next.worldWidth,
                next.worldHeight
            );
            return dist < 40;
        });
        if (causedShipDeath) continue;

        spawns.push({ x: photon.x, y: photon.y });
    }

    return spawns;
}
