import type { Graphics } from 'pixi.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { areAllied } from '#lib/game/teams/teams.js';
import { collectBuildBeamLinks } from '#lib/renderer/helpers/renderHelpers.js';
import { phaseOffset } from '#lib/renderer/fx/phaseOffset.js';
import { isSegmentVisibleUnderFog } from '#lib/renderer/fx/fogVisibility.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

export type ResolvePos = (id: string, x: number, y: number) => { x: number; y: number };

export interface CombatFxFogOpts {
    fogOn: boolean;
    vision: VisionGrid | null;
    localSlot: number | null;
}

export interface DrawBuildBeamsOpts extends CombatFxFogOpts {
    iconMode: boolean;
    nowSec: number;
    resolvePos: ResolvePos;
}

export function drawBuildBeams(g: Graphics, state: WarfrontState, opts: DrawBuildBeamsOpts): void {
    const { iconMode, fogOn, vision, localSlot, nowSec, resolvePos } = opts;
    for (const link of collectBuildBeamLinks(state)) {
        const from = resolvePos(link.unitId, link.fromX, link.fromY);
        const to = resolvePos(link.targetId, link.toX, link.toY);

        if (fogOn && vision) {
            const unit = state.units[link.unitId];
            if (!unit) throw new Error(`drawBuildBeams: missing unit ${link.unitId}`);
            const target = state.structures[link.targetId] ?? state.units[link.targetId];
            if (!target) throw new Error(`drawBuildBeams: missing target ${link.targetId}`);
            const localOwns =
                localSlot !== null &&
                (areAllied(state, unit.owner, localSlot) || areAllied(state, target.owner, localSlot));
            if (
                !localOwns &&
                !isSegmentVisibleUnderFog(true, vision, from.x, from.y, to.x, to.y)
            ) {
                continue;
            }
        }

        const phase = phaseOffset(link.unitId);
        const pulse = 0.55 + 0.45 * Math.sin(nowSec * 7 + phase);
        const width = iconMode ? 3.2 : 1.8;
        g.moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({ width: width + 1.4, color: 0xf59e0b, alpha: 0.22 + pulse * 0.2 });
        g.moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({ width, color: 0xfde68a, alpha: 0.45 + pulse * 0.4 });
        g.circle(from.x, from.y, iconMode ? 4 : 2.5).fill({
            color: 0xfbbf24,
            alpha: 0.5 + pulse * 0.35
        });
        g.circle(to.x, to.y, iconMode ? 5 : 3).fill({
            color: 0xfde68a,
            alpha: 0.4 + pulse * 0.35
        });
    }
}

export { drawTracers, type DrawTracersOpts } from '#lib/renderer/fx/drawTracers.js';
export {
    ExplosionGlowPool,
    ExplosionSpritePool,
    type ExplosionFogOpts
} from '#lib/renderer/fx/explosionPools.js';

/**
 * Soften concurrent blasts so additive blooms don't white-out the battlefield.
 * 1–2 explosions stay punchy; dense barrages taper toward ~0.35.
 */
export function explosionStackMul(count: number): number {
    if (count <= 1) return 1;
    return Math.max(0.35, 1 / Math.sqrt(count * 0.55));
}
