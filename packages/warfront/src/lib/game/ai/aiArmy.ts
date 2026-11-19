import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { applyCommand } from '#lib/game/actions/commanderOrders.js';
import type { AiView } from '#lib/game/ai/aiView.js';
import { dist, distSq, sortedIds } from '#lib/game/simulation/entityHelpers.js';
import { isHostile } from '#lib/game/teams/teams.js';

/** Hostile units this close to the HQ count as a base threat. */
const DEFENSE_RADIUS = 650;
const DEFENSE_RADIUS_SQ = DEFENSE_RADIUS * DEFENSE_RADIUS;
/** Idle combat beyond this distance from the HQ is pulled home when not under threat. */
const RALLY_HOME_DIST = 500;

export function manageArmy(state: WarfrontState, view: AiView): void {
    const { hq, config } = view;
    if (!hq) return;

    const threat = findDefenseThreat(state, view);
    if (threat) {
        defendAgainstThreat(state, view, threat);
        return;
    }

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

/** Nearest hostile unit within defense range of the HQ, if any. */
export function findDefenseThreat(state: WarfrontState, view: AiView): { x: number; y: number } | null {
    const { hq } = view;
    if (!hq) return null;

    let best: { x: number; y: number } | null = null;
    let bestD2 = Infinity;
    for (const id of sortedIds(state.units)) {
        const u = state.units[id]!;
        if (!isHostile(state, u.owner, view.player.slotIndex)) continue;
        const d2 = distSq(hq.x, hq.y, u.x, u.y);
        if (d2 > DEFENSE_RADIUS_SQ || d2 >= bestD2) continue;
        bestD2 = d2;
        best = { x: u.x, y: u.y };
    }
    return best;
}

function defendAgainstThreat(
    state: WarfrontState,
    view: AiView,
    threat: { x: number; y: number }
): void {
    if (view.idleCombatUnits.length === 0) return;
    applyCommand(
        state,
        view.player.slotIndex,
        view.idleCombatUnits.map(u => u.id),
        { kind: 'attackMove', x: threat.x, y: threat.y },
        false
    );
}

function rallyIdleCombatHome(state: WarfrontState, view: AiView): void {
    const { hq } = view;
    if (!hq) return;
    for (const unit of view.idleCombatUnits) {
        if (dist(unit.x, unit.y, hq.x, hq.y) > RALLY_HOME_DIST) {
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
