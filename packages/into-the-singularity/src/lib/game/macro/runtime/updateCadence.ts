import type { GameState, MacroState } from '#lib/game/types.js';
import {
    shouldUpdateAnnually,
    shouldUpdateFedMeeting,
    shouldUpdateMonthly,
    shouldUpdateQuarterly
} from '#lib/game/utils/dateUtils.js';
import {
    aggregatePortfolioBtcExcludedFromInGameSupply,
    getPortfolioBitcoinBtcForSupplyAccounting
} from '#lib/game/company/btcSupplyAccounting.js';
import { getMaxGameBtcHoldings } from '#lib/game/market/bitcoin/btcAllocableSupply.js';
import { runGradualMultiYearQuarterlySlices } from '#lib/game/events/processor/multiYearGradualBlackSwan.js';
import {
    decayBtcCirculatingSupply,
    updateDebtToGdp,
    updateGDPGrowth,
    updateEnergyThroughput,
    updateInflation,
    updateInterestRates,
    updateMedianHomePriceBtc,
    updateUnemployment
} from '../macroIndicators';
import { INTEREST_RATE_HISTORY_MAX_DAYS } from '../indicators/interest';

function currentDate(gameState: GameState): Date {
    return gameState.currentDate;
}

function updateDate(date: Date): Date {
    return new Date(date);
}

export function aggregateCompanyBtcHoldings(gameState: GameState): number {
    let total = 0;
    for (const company of gameState.companies.values()) {
        total += getPortfolioBitcoinBtcForSupplyAccounting(company);
    }
    return total;
}

/**
 * Refresh countable corporate BTC aggregates and scarcity denominator before market pricing uses them.
 * Scarcity includes preset treasury headroom (`portfolioBtcExcludedFromInGameSupply`) so large off-float
 * corporate stacks do not falsely max out utilization Day 1.
 */
export function refreshBitcoinSupplyLedgerInMacro(macro: MacroState, gameState: GameState): void {
    macro.companyBtcHoldings = aggregateCompanyBtcHoldings(gameState);
    const allocableCeiling = getMaxGameBtcHoldings(macro);
    const treasuryHeadroom = aggregatePortfolioBtcExcludedFromInGameSupply(gameState.companies);
    macro.btcSupplyScarcityDenom = allocableCeiling + treasuryHeadroom;
}

export function ensurePeriodicUpdateDates(macro: MacroState, date: Date): void {
    if (!macro.lastGdpUpdate) macro.lastGdpUpdate = updateDate(date);
    if (!macro.lastInflationUpdate) macro.lastInflationUpdate = updateDate(date);
    if (!macro.lastUnemploymentUpdate) macro.lastUnemploymentUpdate = updateDate(date);
    if (!macro.lastInterestRateUpdate) macro.lastInterestRateUpdate = updateDate(date);
    if (!macro.lastBtcSupplyDecay) macro.lastBtcSupplyDecay = updateDate(date);
}

function trimInterestRateHistory(macro: MacroState): void {
    const history = macro.interestRateHistory;
    if (history.length <= INTEREST_RATE_HISTORY_MAX_DAYS) return;
    macro.interestRateHistory = history.slice(-INTEREST_RATE_HISTORY_MAX_DAYS);
}

export function runQuarterlyMacroUpdates(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastGdpUpdate;
    const date = currentDate(gameState);
    if (!lastUpdate || !shouldUpdateQuarterly(lastUpdate, date)) return;
    runGradualMultiYearQuarterlySlices(macro, gameState);
    updateDebtToGdp(macro);
    updateGDPGrowth(macro, gameState);
    updateEnergyThroughput(macro);
    updateMedianHomePriceBtc(macro);
    macro.lastGdpUpdate = updateDate(date);
}

export function runMonthlyInflationUpdate(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastInflationUpdate;
    const date = currentDate(gameState);
    if (!lastUpdate || !shouldUpdateMonthly(lastUpdate, date)) return;
    updateInflation(macro, gameState);
    macro.lastInflationUpdate = updateDate(date);
}

export function runQuarterlyUnemploymentUpdate(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastUnemploymentUpdate;
    const date = currentDate(gameState);
    if (!lastUpdate || !shouldUpdateQuarterly(lastUpdate, date)) return;
    updateUnemployment(macro);
    macro.lastUnemploymentUpdate = updateDate(date);
}

export function runFedMeetingUpdate(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastInterestRateUpdate;
    const date = currentDate(gameState);
    if (!lastUpdate || !shouldUpdateFedMeeting(lastUpdate, date)) return;
    updateInterestRates(macro);
    macro.lastInterestRateUpdate = updateDate(date);
    macro.interestRateHistory.push(macro.interestRate);
    trimInterestRateHistory(macro);
}

export function runAnnualBtcSupplyDecay(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastBtcSupplyDecay;
    const date = currentDate(gameState);
    if (!lastUpdate || !shouldUpdateAnnually(lastUpdate, date)) return;
    decayBtcCirculatingSupply(macro);
    macro.lastBtcSupplyDecay = updateDate(date);
}
