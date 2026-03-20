import type { GameState } from '../../../types';
import { GOVERNMENT_BTC_RESERVE_FRACTION } from '../../../constants/gameConstants';
import { getBtcSupplyInfo } from '../../../market/bitcoin';
import { resolveCompaniesMap } from '../../../state/resolveCompaniesMap';
import { appendTriggeredEventToLog, findBlackSwanEvent } from '../core';

function appendDebtPaydownLog(
    state: GameState,
    previousDebtToGdp: number,
    nextDebtToGdp: number
): void {
    const debtPaydownEvent = findBlackSwanEvent('bitcoin_standard');
    if (!debtPaydownEvent) return;
    const previousPercent = Math.round(previousDebtToGdp * 100);
    const nextPercent = Math.round(nextDebtToGdp * 100);
    appendTriggeredEventToLog(
        state,
        {
            ...debtPaydownEvent,
            id: 'debt_paydown',
            name: 'Debt paydown',
            description: `Governments used Bitcoin reserves to pay down debt; debt-to-GDP fell from ${previousPercent}% to ${nextPercent}%.`,
            severity: 2
        },
        'world_event'
    );
}

export function applyDebtPaydownAtBitcoinStandard(
    state: GameState,
    effectiveBitcoinPrice: number
): void {
    const macro = state.macro;
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    if (effectiveBitcoinPrice <= 0 || globalGdp <= 0) return;

    const companies = resolveCompaniesMap(state);
    const supplyInfo = getBtcSupplyInfo(macro, companies);
    const governmentReserveBitcoin = supplyInfo.maxGameHoldings * GOVERNMENT_BTC_RESERVE_FRACTION;
    const debtInBitcoin = (macro.debtToGdp * globalGdp) / effectiveBitcoinPrice;
    const bitcoinUsedForPaydown = Math.min(governmentReserveBitcoin, debtInBitcoin);
    const debtReduction = bitcoinUsedForPaydown * effectiveBitcoinPrice;
    const previousDebtToGdp = macro.debtToGdp;
    const nextDebtToGdp = Math.max(0, macro.debtToGdp - debtReduction / globalGdp);
    macro.debtToGdp = nextDebtToGdp;
    if (previousDebtToGdp === nextDebtToGdp) return;
    appendDebtPaydownLog(state, previousDebtToGdp, nextDebtToGdp);
}
