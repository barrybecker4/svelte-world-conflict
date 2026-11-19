import type { Company } from '#lib/game/types.js';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';
import { getPortfolioBitcoinBtcForSupplyAccounting } from '#lib/game/company/btcSupplyAccounting.js';

export function allocableBtcSupply(macro: { btcCirculatingSupply?: number }): number | null {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (supply == null || supply <= 0) return null;
    const displaySupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    if (displaySupply <= 0) return null;
    return displaySupply;
}

export function sumPortfolioBitcoinBtc(companies: Map<string, Company>): number {
    let totalHeld = 0;
    for (const company of companies.values()) {
        if (!company.portfolio || typeof company.portfolio !== 'object') continue;
        const raw = getPortfolioBitcoinBtcForSupplyAccounting(company);
        if (Number.isFinite(raw) && raw > 0) totalHeld += raw;
    }
    return totalHeld;
}

/**
 * Under Bitcoin standard, portfolio.bitcoin must be in BTC and total held cannot exceed allocable supply.
 * Throws if loaded state violates this so we fail fast instead of displaying wrong values.
 */
export function assertPortfolioBitcoinUnits(
    companies: Map<string, Company>,
    macro: { monetaryStandard?: string; btcCirculatingSupply?: number }
): void {
    if (macro?.monetaryStandard !== 'bitcoin') return;
    const displaySupply = allocableBtcSupply(macro);
    if (displaySupply == null) return;
    const totalHeld = sumPortfolioBitcoinBtc(companies);
    if (totalHeld > displaySupply) {
        throw new Error(
            `Invalid state: total portfolio.bitcoin (${totalHeld}) exceeds allocable supply (${displaySupply}). ` +
                `portfolio.bitcoin must be in BTC, not satoshis.`
        );
    }
}
