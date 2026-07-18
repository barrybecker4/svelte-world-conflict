import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import type { Mine, Player, StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { applyCommand, applyPlaceStructure, canProduce } from '$lib/game/actions/commands';
import { getAiConfig, type AiDifficultyConfig } from '$lib/game/ai/aiDifficultyConfig';
import { getStateRng, persistRngState } from '$lib/game/ai/stateRng';
import { dist, distSq, isStructureComplete, sortedIds } from '$lib/game/simulation/entityHelpers';
import { validatePlacement } from '$lib/game/simulation/placement';

const ENGINEER_TARGET = 4;
const TOWER_TARGET = 2;

interface AiView {
    player: Player;
    config: AiDifficultyConfig;
    hq: StructureState | null;
    structures: StructureState[];
    engineers: UnitState[];
    idleEngineers: UnitState[];
    combatUnits: UnitState[];
    idleCombatUnits: UnitState[];
    counts: Partial<Record<StructureTypeId, number>>;
}

/** Scripted state-machine commander; runs inside tickFrame so it is deterministic on every client. */
export function processWarfrontAI(state: WarfrontState): void {
    if (state.phase !== 'playing') return;

    for (const player of state.players) {
        if (!player.isAI || player.eliminated) continue;
        const config = getAiConfig(player.difficulty ?? 'medium');
        const intervalTicks = Math.max(1, Math.round(config.decisionIntervalSec * WARFRONT_CONSTANTS.TICK_RATE_HZ));
        // Stagger AI players across ticks.
        if ((state.tick + player.slotIndex) % intervalTicks !== 0) continue;
        runAiPass(state, player, config);
    }
}

function runAiPass(state: WarfrontState, player: Player, config: AiDifficultyConfig): void {
    const view = buildView(state, player, config);
    if (!view.hq) return;

    manageEconomy(state, view);
    manageProduction(state, view);
    manageResearch(state, view);
    manageArmy(state, view);
}

function buildView(state: WarfrontState, player: Player, config: AiDifficultyConfig): AiView {
    const slot = player.slotIndex;
    const structures: StructureState[] = [];
    const counts: Partial<Record<StructureTypeId, number>> = {};
    let hq: StructureState | null = null;

    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== slot) continue;
        structures.push(s);
        counts[s.type] = (counts[s.type] ?? 0) + 1;
        if (s.type === 'hq') hq = s;
    }

    const engineers: UnitState[] = [];
    const idleEngineers: UnitState[] = [];
    const combatUnits: UnitState[] = [];
    const idleCombatUnits: UnitState[] = [];
    for (const id of sortedIds(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== slot) continue;
        if (UNIT_TYPES[u.type].buildPower > 0) {
            engineers.push(u);
            if (u.orders.length === 0) idleEngineers.push(u);
        } else if (UNIT_TYPES[u.type].weapon !== 'none') {
            combatUnits.push(u);
            if (u.orders.length === 0) idleCombatUnits.push(u);
        }
    }

    return { player, config, hq, structures, engineers, idleEngineers, combatUnits, idleCombatUnits, counts };
}

function manageEconomy(state: WarfrontState, view: AiView): void {
    const { hq, config, counts } = view;
    if (!hq || view.idleEngineers.length === 0) return;
    const slot = view.player.slotIndex;
    const economy = state.economies[slot]!;

    const extractors = counts.extractor ?? 0;
    const powerPlants = counts.powerPlant ?? 0;
    const factories = counts.factory ?? 0;

    // Priority ladder; place at most one structure per pass.
    if (extractors < 2 || (extractors < config.maxExtractors && economy.massIncome < economy.massDrain * 1.1)) {
        if (buildExtractor(state, view)) return;
    }
    if (powerPlants < 1 || economy.energyIncome < economy.energyDrain * 1.15 || economy.energy < 50) {
        if (buildNear(state, view, 'powerPlant', hq.x, hq.y)) return;
    }
    if (factories < 1) {
        if (buildNear(state, view, 'factory', hq.x, hq.y)) return;
    }
    if (config.usesResearch && (counts.researchPlant ?? 0) < 1 && factories >= 1) {
        if (buildNear(state, view, 'researchPlant', hq.x, hq.y)) return;
    }
    if ((counts.tower ?? 0) < TOWER_TARGET && factories >= 1) {
        if (buildNear(state, view, 'tower', hq.x, hq.y)) return;
    }
    if (factories < config.maxFactories && economy.massIncome > 8) {
        if (buildNear(state, view, 'factory', hq.x, hq.y)) return;
    }
    if (extractors < config.maxExtractors) {
        if (buildExtractor(state, view)) return;
    }

    // Leftover idle engineers assist the busiest factory.
    const factory = view.structures.find(s => s.type === 'factory' && isStructureComplete(s));
    if (factory) {
        for (const engineer of view.idleEngineers) {
            applyCommand(
                state,
                view.player.slotIndex,
                [engineer.id],
                { kind: 'assist', x: factory.x, y: factory.y, targetId: factory.id },
                false
            );
        }
    }
}

function buildExtractor(state: WarfrontState, view: AiView): boolean {
    const { hq } = view;
    if (!hq) return false;
    const mine = nearestFreeMine(state, hq.x, hq.y);
    if (!mine) return false;
    const engineer = nearestIdleEngineer(view, mine.x, mine.y);
    if (!engineer) return false;
    const placed = applyPlaceStructure(state, view.player.slotIndex, 'extractor', mine.x, mine.y, [engineer.id], false);
    if (placed) {
        view.idleEngineers.splice(view.idleEngineers.indexOf(engineer), 1);
        return true;
    }
    return false;
}

function buildNear(state: WarfrontState, view: AiView, type: StructureTypeId, baseX: number, baseY: number): boolean {
    const engineer = nearestIdleEngineer(view, baseX, baseY);
    if (!engineer) return false;

    const rng = getStateRng(state);
    const def = STRUCTURE_TYPES[type];
    let placedAt: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 12 && !placedAt; attempt++) {
        const angle = rng.next() * Math.PI * 2;
        const radius = STRUCTURE_TYPES.hq.radius + def.radius + 30 + attempt * 22 + rng.next() * 20;
        const x = baseX + Math.cos(angle) * radius;
        const y = baseY + Math.sin(angle) * radius;
        if (validatePlacement(state, type, x, y).ok) {
            placedAt = { x, y };
        }
    }
    persistRngState(state, rng);
    if (!placedAt) return false;

    const placed = applyPlaceStructure(
        state,
        view.player.slotIndex,
        type,
        placedAt.x,
        placedAt.y,
        [engineer.id],
        false
    );
    if (placed) {
        view.idleEngineers.splice(view.idleEngineers.indexOf(engineer), 1);
        return true;
    }
    return false;
}

function manageProduction(state: WarfrontState, view: AiView): void {
    const slot = view.player.slotIndex;
    const needEngineers = view.engineers.length < ENGINEER_TARGET;
    const unlocked = new Set(state.research[slot]?.unlocked ?? []);

    for (const factory of view.structures) {
        const def = STRUCTURE_TYPES[factory.type];
        if (!def.isFactory || !isStructureComplete(factory)) continue;

        if (factory.type === 'hq') {
            if (needEngineers && !factory.production && factory.buildQueue.length === 0) {
                factory.buildQueue.push('engineer');
            }
            continue;
        }

        // Keep land factories on auto-build with a composition-driven type.
        const desired = pickUnitType(state, view, unlocked);
        if (factory.autoBuild !== desired && canProduce(state, factory, slot, desired)) {
            factory.autoBuild = desired;
        }
    }
}

function pickUnitType(state: WarfrontState, view: AiView, unlocked: Set<string>): UnitTypeId {
    let tanks = 0;
    let artillery = 0;
    let scouts = 0;
    for (const unit of view.combatUnits) {
        if (unit.type === 'tank' || unit.type === 'heavyTank') tanks++;
        else if (unit.type === 'mobileArtillery' || unit.type === 'rocketTruck') artillery++;
        else if (unit.type === 'scout') scouts++;
    }
    const total = Math.max(1, tanks + artillery + scouts);
    if (state.gameplaySettings.fogOfWar && scouts / total < 0.08) return 'scout';
    if (artillery / total < 0.25) return unlocked.has('heavyVehicles') ? 'rocketTruck' : 'mobileArtillery';
    return unlocked.has('heavyVehicles') ? 'heavyTank' : 'tank';
}

function manageResearch(state: WarfrontState, view: AiView): void {
    if (!view.config.usesResearch) return;
    const slot = view.player.slotIndex;
    const research = state.research[slot]!;
    const unlocked = new Set(research.unlocked);

    const priorities = ['heavyVehicles', 'improvedExtraction', 'advancedDefense', 'efficientPower', 'advancedArtillery'] as const;
    for (const plant of view.structures) {
        if (plant.type !== 'researchPlant' || !isStructureComplete(plant) || plant.researchProjectId) continue;
        for (const projectId of priorities) {
            if (unlocked.has(projectId)) continue;
            plant.researchProjectId = projectId;
            break;
        }
    }
}

function manageArmy(state: WarfrontState, view: AiView): void {
    const { hq, config } = view;
    if (!hq) return;

    if (view.combatUnits.length < config.attackWaveSize) {
        // Rally idle units that wandered far from home while waiting for the wave.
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

function findAttackTarget(state: WarfrontState, view: AiView): { x: number; y: number } | null {
    const { hq } = view;
    if (!hq) return null;
    let best: StructureState | null = null;
    let bestD2 = Infinity;
    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner === view.player.slotIndex) continue;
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
        if (u.owner === view.player.slotIndex) continue;
        const d2 = distSq(hq.x, hq.y, u.x, u.y);
        if (d2 < bestD2) {
            bestD2 = d2;
            best = null;
            return { x: u.x, y: u.y };
        }
    }
    return null;
}

function nearestFreeMine(state: WarfrontState, x: number, y: number): Mine | null {
    let best: Mine | null = null;
    let bestD2 = Infinity;
    for (const mine of state.arena.mines) {
        if (mine.extractorId) continue;
        const d2 = distSq(mine.x, mine.y, x, y);
        if (d2 < bestD2) {
            bestD2 = d2;
            best = mine;
        }
    }
    return best;
}

function nearestIdleEngineer(view: AiView, x: number, y: number): UnitState | null {
    let best: UnitState | null = null;
    let bestD2 = Infinity;
    for (const engineer of view.idleEngineers) {
        const d2 = distSq(engineer.x, engineer.y, x, y);
        if (d2 < bestD2) {
            bestD2 = d2;
            best = engineer;
        }
    }
    return best;
}
