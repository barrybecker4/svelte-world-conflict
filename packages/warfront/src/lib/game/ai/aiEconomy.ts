import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { Mine, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { applyCommand } from '#lib/game/actions/commanderOrders.js';
import { applyPlaceStructure } from '#lib/game/actions/placeStructure.js';
import { getStateRng, persistRngState } from '#lib/game/ai/stateRng.js';
import type { AiView } from '#lib/game/ai/aiView.js';
import { nearestIdleEngineer } from '#lib/game/ai/aiView.js';
import { distSq, isStructureComplete } from '#lib/game/simulation/entityHelpers.js';
import { validatePlacement } from '#lib/game/simulation/map/placement.js';

const TOWER_TARGET = 2;

export function manageEconomy(state: WarfrontState, view: AiView): void {
    const { hq, config, counts } = view;
    if (!hq || view.idleEngineers.length === 0) return;
    const slot = view.player.slotIndex;
    const economy = state.economies[slot]!;

    const extractors = counts.extractor ?? 0;
    const powerPlants = counts.powerPlant ?? 0;
    const factories = counts.factory ?? 0;

    if (extractors < 2 || (extractors < config.maxExtractors && economy.massIncome < economy.massDrain * 1.1)) {
        if (buildExtractor(state, view)) return;
    }
    if (
        powerPlants < config.maxPowerPlants &&
        (powerPlants < 1 || economy.energyIncome < economy.energyDrain * 1.15 || economy.energy < 50)
    ) {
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
