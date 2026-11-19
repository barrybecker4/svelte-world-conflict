import type { MacroState } from '#lib/game/types.js';
import type { CurrencyMode } from '#lib/game/utils/currencyDisplay.js';
import { formatCurrency } from '#lib/utils/currencyFormatting.js';
import { formatBitcoinAmount, toNumeraireForDisplay } from '#lib/game/utils/currencyDisplay.js';

/**
 * Format a value from an AcquisitionImpactReport row the same way PortfolioPanel does:
 * raw portfolio fields are units (BTC, oz, index shares), not display numeraire.
 */
export function formatAcquisitionImpactRowAmount(
    rowKey: string,
    raw: number,
    macro: MacroState | null,
    mode: CurrencyMode
): string {
    if (!macro) return formatCurrency(raw, null, mode);

    const ap = macro.assetPrices;
    const isBtcStd = macro.monetaryStandard === 'bitcoin';

    if (rowKey === 'cash') {
        return isBtcStd ? formatBitcoinAmount(raw) : formatCurrency(raw, macro, mode);
    }

    if (rowKey === 'bitcoin') {
        if (isBtcStd) return formatBitcoinAmount(raw);
        const usdMv = toNumeraireForDisplay(raw * ap.bitcoin, macro);
        return formatCurrency(usdMv, macro, mode);
    }

    let mv: number;
    switch (rowKey) {
        case 'stock_index':
            mv = raw * ap.stockIndex;
            break;
        case 'bond_index':
            mv = raw * ap.bondIndex;
            break;
        case 'gold':
            mv = raw * ap.gold;
            break;
        case 'real_estate':
            mv = raw * ap.realEstate;
            break;
        default:
            return formatCurrency(raw, macro, mode);
    }

    const displayVal = isBtcStd ? mv : toNumeraireForDisplay(mv, macro);
    return formatCurrency(displayVal, macro, mode);
}
