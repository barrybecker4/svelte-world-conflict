import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { applyDamageToStructure, applyDamageToUnit, spawnExplosion } from '#lib/game/simulation/combat/damage.js';
import type { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { isUnit } from '#lib/game/simulation/spatialHash.js';
import { areAllied } from '#lib/game/teams/teams.js';

/** Advance all arcing shells; detonate with area damage on landing. */
export function stepProjectiles(state: WarfrontState, hash: SpatialHash): void {
    // ticksTotal is measured in 1× sim ticks; advance by gameSpeed so shells
    // keep the same game-time flight duration as units/economy at any speed.
    const tickAdvance = state.gameplaySettings.gameSpeed;
    const landed: number[] = [];
    for (let i = 0; i < state.projectiles.length; i++) {
        const p = state.projectiles[i]!;
        p.ticksElapsed += tickAdvance;
        const t = Math.min(1, p.ticksElapsed / p.ticksTotal);
        p.x = p.startX + (p.targetX - p.startX) * t;
        p.y = p.startY + (p.targetY - p.startY) * t;
        if (p.ticksElapsed >= p.ticksTotal) landed.push(i);
    }

    for (let j = landed.length - 1; j >= 0; j--) {
        const p = state.projectiles[landed[j]!]!;
        state.projectiles.splice(landed[j]!, 1);
        spawnExplosion(
            state,
            p.targetX,
            p.targetY,
            p.style === 'fireball' || p.aoe > 50 ? 'large' : 'medium'
        );

        // Collect victims first: applying damage mutates entity records.
        const victims: Array<{ id: string; falloff: number }> = [];
        hash.forEachInRadius(p.targetX, p.targetY, p.aoe, (entity, d2) => {
            if (areAllied(state, entity.owner, p.owner)) return;
            const d = Math.sqrt(d2);
            victims.push({ id: entity.id, falloff: 1 - (d / p.aoe) * 0.5 });
        });
        for (const victim of victims) {
            const unit = state.units[victim.id];
            if (unit) {
                applyDamageToUnit(state, unit, p.damage * victim.falloff, p.owner);
                continue;
            }
            const structure = state.structures[victim.id];
            if (structure) {
                applyDamageToStructure(state, structure, p.damage * victim.falloff, p.owner);
            }
        }
    }
}
