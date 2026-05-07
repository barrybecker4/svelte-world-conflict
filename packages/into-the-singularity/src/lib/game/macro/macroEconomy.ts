import type { MacroState, GameState } from '../types';
import {
    updateMarketSentiment,
    updateFearIndexMeanReversion,
    updatePoliticalStabilityMeanReversion,
    updateBitcoinAdoption,
    updateFiatConfidence,
    checkMonetaryStandardTransition,
    updateEffectiveInterestRate,
    updateExpectations
} from './macroIndicators';
import { updateGlobalAIPopulation } from './runtime/aiPopulation';
import { applyCumulativeInflationDaily } from './runtime/cumulativeInflation';
import {
    ensurePeriodicUpdateDates,
    refreshBitcoinSupplyLedgerInMacro,
    runAnnualBtcSupplyDecay,
    runFedMeetingUpdate,
    runMonthlyInflationUpdate,
    runQuarterlyMacroUpdates,
    runQuarterlyUnemploymentUpdate
} from './runtime/updateCadence';

export function updateMacroEconomy(macro: MacroState, gameState: GameState): void {
    const currentDate = gameState.currentDate;
    refreshBitcoinSupplyLedgerInMacro(macro, gameState);
    ensurePeriodicUpdateDates(macro, currentDate);

    runQuarterlyMacroUpdates(macro, gameState);
    runMonthlyInflationUpdate(macro, gameState);
    runQuarterlyUnemploymentUpdate(macro, gameState);
    runFedMeetingUpdate(macro, gameState);

    updateEffectiveInterestRate(macro);
    updateExpectations(macro);
    updateMarketSentiment(macro);
    updateFearIndexMeanReversion(macro);
    updatePoliticalStabilityMeanReversion(macro);
    updateBitcoinAdoption(macro, gameState);
    runAnnualBtcSupplyDecay(macro, gameState);
    updateFiatConfidence(macro, gameState);
    checkMonetaryStandardTransition(macro, gameState);
    applyCumulativeInflationDaily(macro);
}
export { updateGlobalAIPopulation } from './runtime/aiPopulation';
