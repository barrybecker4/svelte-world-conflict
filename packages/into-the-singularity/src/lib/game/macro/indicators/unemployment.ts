import type { MacroState, GameState } from '../../types';
import type { GlobalAIPopulation } from '../../types/macro';
import { getMaxUnemploymentCap } from './caps';

const BASE_UNEMPLOYMENT = 0.05;
const UNEMPLOYMENT_FLOOR = 0.02;
const MAX_HISTORY_DAYS = 180;

function getAIImpact(macro: MacroState): number {
    const population = macro.globalAIPopulation as GlobalAIPopulation;
    const total = population?.total || 0;
    return (total / 1_000_000) * 0.001;
}

function computeGrowthImpact(gdpGrowthRate: number): number {
    if (gdpGrowthRate > 0.03) return -gdpGrowthRate * 3;
    if (gdpGrowthRate < 0.01) return -gdpGrowthRate * 1.5;
    return -gdpGrowthRate * 2;
}

function trimUnemploymentHistory(macro: MacroState): void {
    const history = macro.unemploymentHistory;
    if (history.length <= MAX_HISTORY_DAYS) return;
    macro.unemploymentHistory = history.slice(-MAX_HISTORY_DAYS);
}

export function updateUnemployment(macro: MacroState, gameState: GameState): void {
    const aiImpact = getAIImpact(macro);
    const growthImpact = computeGrowthImpact(macro.gdpGrowthRate);
    macro.previousUnemploymentRate = macro.unemploymentRate;
    const maxCap = getMaxUnemploymentCap(macro);
    const rawRate = BASE_UNEMPLOYMENT + aiImpact + growthImpact;
    const clamped = Math.max(UNEMPLOYMENT_FLOOR, Math.min(maxCap, rawRate));
    macro.unemploymentRate = Math.min(1, clamped);
    macro.unemploymentHistory.push(macro.unemploymentRate);
    trimUnemploymentHistory(macro);
}
