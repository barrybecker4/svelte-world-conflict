import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';
import { applyCommand } from '$lib/game/actions/commands';
import type { AiView } from '$lib/game/ai/aiView';
import { dist, distSq, sortedIds } from '$lib/game/simulation/entityHelpers';
import { isHostile } from '$lib/game/teams/teams';

export function manageArmy(state: WarfrontState, view: AiView): void {
    const { hq, config } = view;
    if (!hq) return;

    const elapsedSec = state.tick / WARFRONT_CONSTANTS.TICK_RATE_HZ;
    if (elapsedSec < config.attackDelaySec || view.combatUnits.length < config.attackWaveSize) {
        rallyIdleCombatHome(state, view);
        return;
    }

    const target = findAttackTarget(state, view);
    if (!target) return;

    const defenders = Math.floor(view.combatUnits.length * config.defenderFraction);
    const attackers = view.idleCombatUnits.slice(0, Math.max(0, view.idleCombatUnits.length - defenders));
    if (attackers.length === 0) return;

    applyCommand(
        state,
        view.player.slotIndex,
        attackers.map(u => u.id),
        { kind: 'attackMove', x: target.x, y: target.y },
        false
    );
}

function rallyIdleCombatHome(state: WarfrontState, view: AiView): void {
    const { hq } = view;
    if (!hq) return;
    for (const unit of view.idleCombatUnits) {
        if (dist(unit.x, unit.y, hq.x, hq.y) > 500) {
            applyCommand(
                state,
                view.player.slotIndex,
                [unit.id],
                { kind: 'attackMove', x: hq.x, y: hq.y },
                false
            );
        }
    }
}

/** Prefer nearest enemy HQ (weighted), else nearest enemy structure, else nearest unit. */
export function findAttackTarget(state: WarfrontState, view: AiView): { x: number; y: number } | null {
    const { hq } = view;
    if (!hq) return null;
    let best: StructureState | null = null;
    let bestD2 = Infinity;
    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (!isHostile(state, s.owner, view.player.slotIndex)) continue;
        const weight = s.type === 'hq' ? 0.55 : 1;
        const d2 = distSq(hq.x, hq.y, s.x, s.y) * weight;
        if (d2 < bestD2) {
            bestD2 = d2;
            best = s;
        }
    }
    if (best) return { x: best.x, y: best.y };

    for (const id of sortedIds(state.units)) {
        const u = state.units[id]!;
        if (!isHostile(state, u.owner, view.player.slotIndex)) continue;
        const d2 = distSq(hq.x, hq.y, u.x, u.y);
        if (d2 < bestD2) {
            bestD2 = d2;
            return { x: u.x, y: u.y };
        }
    }
    return null;
}
