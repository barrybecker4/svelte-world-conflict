import type { Company } from '#lib/game/types.js';

export function getPortfolioBitcoinExcludedFromInGameSupply(company: Company): number {
    const raw = company.portfolioBtcExcludedFromInGameSupply;
    if (raw == null || !Number.isFinite(raw) || raw <= 0) return 0;
    return raw;
}

/** Sum of `portfolioBtcExcludedFromInGameSupply` (preset treasuries modeled off the in-game float). */
export function aggregatePortfolioBtcExcludedFromInGameSupply(companies: Map<string, Company>): number {
    let sum = 0;
    for (const c of companies.values()) {
        sum += getPortfolioBitcoinExcludedFromInGameSupply(c);
    }
    return sum;
}

/** BTC counted against in-game allocable supply / utilization / scarcity mechanics. */
export function getPortfolioBitcoinBtcForSupplyAccounting(company: Company): number {
    const held = company.portfolio?.bitcoin ?? 0;
    const excluded = getPortfolioBitcoinExcludedFromInGameSupply(company);
    return Math.max(0, held - excluded);
}

export function clampPortfolioBitcoinExcludedReserve(company: Company): void {
    const held = company.portfolio?.bitcoin ?? 0;
    const excluded = getPortfolioBitcoinExcludedFromInGameSupply(company);
    if (excluded <= 0) return;
    if (excluded > held) {
        company.portfolioBtcExcludedFromInGameSupply = held;
    }
}

/** When BTC leaves a company's portfolio, reduce excluded reserve first (off-market treasury sells). */
export function applyPortfolioBitcoinSellSupplyAccounting(company: Company, quantitySold: number): void {
    if (quantitySold <= 0) return;
    const excluded = getPortfolioBitcoinExcludedFromInGameSupply(company);
    if (excluded <= 0) return;
    company.portfolioBtcExcludedFromInGameSupply = Math.max(0, excluded - quantitySold);
}

/** Transfer BTC between companies under fiat standard; excluded reserves move with the coins first. */
export function transferPortfolioBitcoinBetweenCompaniesForSupplyAccounting(
    from: Company,
    to: Company,
    amount: number
): void {
    if (amount <= 0) return;
    const fromExcluded = getPortfolioBitcoinExcludedFromInGameSupply(from);
    const moveExcluded = Math.min(amount, fromExcluded);
    if (moveExcluded > 0) {
        from.portfolioBtcExcludedFromInGameSupply = fromExcluded - moveExcluded;
        to.portfolioBtcExcludedFromInGameSupply = getPortfolioBitcoinExcludedFromInGameSupply(to) + moveExcluded;
    }
}
