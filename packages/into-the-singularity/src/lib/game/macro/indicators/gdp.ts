import type { GameState, MacroState } from '../../types';
import { getEffectiveGlobalGdpBtc } from '#lib/game/company/market/tam.js';
import { calculateEffectiveQuarterlyGrowthFactor, sumGdpChangeFromActiveEvents } from '../macroIndicatorsCalculations';
import { calculateAIWorkforcePercentage } from './caps';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION,
    GDP_VELOCITY_MAX_EXTRA_FROM_AI
} from '../../constants/bitcoinConstants';
import {
    applyWealthStateUpdate,
    calculateGdpGrowthComponents,
    calculateQuarterlyGrowthRate,
    calculateWealthStateUpdate
} from './growth/gdpCalculations';

const QUARTERLY_FACTOR = 0.25;
const VELOCITY_GROWTH_PER_QUARTER = 0.005;
const VELOCITY_CEILING = 1.5;
/** Under Bitcoin standard, nominal GDP in BTC is capped at allocable supply (velocity ≤ 1) so valuations never exceed the 21M supply limit. */
const BTC_VELOCITY_CAP = 1;
function computeEffectiveVelocityForGdpCap(macro: MacroState): number {
    const aiShare = calculateAIWorkforcePercentage(macro);
    const extraFromAi = GDP_VELOCITY_MAX_EXTRA_FROM_AI * Math.sqrt(aiShare);
    const raw = GDP_VELOCITY_AT_BTC_TRANSITION + extraFromAi;
    return Math.min(raw, BTC_VELOCITY_CAP);
}

function applyNominalGdpGrowth(macro: MacroState, effectiveQuarterlyGrowth: number): void {
    const currentGdp = macro.globalGdp || 100_000_000_000_000;
    macro.globalGdp = currentGdp * (1 + effectiveQuarterlyGrowth);
}

function updateVelocityOfMoney(macro: MacroState): number {
    const currentVelocity = macro.velocityOfMoney ?? 1.0;
    const nextVelocity = Math.min(VELOCITY_CEILING, currentVelocity * (1 + VELOCITY_GROWTH_PER_QUARTER));
    macro.velocityOfMoney = nextVelocity;
    return nextVelocity;
}

function applyBitcoinGdpGrowth(macro: MacroState, effectiveQuarterlyGrowth: number): void {
    if (macro.monetaryStandard !== 'bitcoin') return;
    if (macro.globalGdpBtc == null || macro.globalGdpBtc <= 0) {
        const derived = getEffectiveGlobalGdpBtc(macro);
        if (derived > 0) {
            macro.globalGdpBtc = derived;
        }
    }
    if (macro.globalGdpBtc == null) return;

    const deflationQuarterly = (macro.btcDeflationRate ?? 0) * QUARTERLY_FACTOR;
    const velocityOfMoney = updateVelocityOfMoney(macro);
    const velocityGrowth = (velocityOfMoney - 1) * 0.01;

    macro.globalGdpBtc =
        macro.globalGdpBtc * (1 + effectiveQuarterlyGrowth) * (1 - deflationQuarterly) * (1 + velocityGrowth);

    if (macro.globalGdpBtc <= 0) {
        macro.globalGdpBtc = 1e-9;
    }

    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const maxGdpBtc = allocableSupply * computeEffectiveVelocityForGdpCap(macro);
    macro.globalGdpBtc = Math.min(macro.globalGdpBtc, maxGdpBtc);
}

export function updateGDPGrowth(macro: MacroState, gameState: GameState): void {
    const wealthStateUpdate = calculateWealthStateUpdate(macro);
    const growthComponents = calculateGdpGrowthComponents(macro, wealthStateUpdate.wealthChangeRate);

    applyWealthStateUpdate(macro, wealthStateUpdate);
    const baseGrowthRate = calculateQuarterlyGrowthRate(macro, growthComponents);
    const eventGdpDelta = sumGdpChangeFromActiveEvents(macro.activeEvents ?? [], gameState.currentDate);
    macro.gdpGrowthRate = Math.max(
        growthComponents.minimumGrowth,
        Math.min(growthComponents.maximumGrowth, baseGrowthRate + eventGdpDelta)
    );

    const quarterlyGrowthFactor = calculateEffectiveQuarterlyGrowthFactor(macro);
    const effectiveQuarterlyGrowth = macro.gdpGrowthRate * QUARTERLY_FACTOR * quarterlyGrowthFactor;

    applyNominalGdpGrowth(macro, effectiveQuarterlyGrowth);
    applyBitcoinGdpGrowth(macro, effectiveQuarterlyGrowth);
}
