import type { Company, GameState, TradeItem } from '#lib/game/types.js';

function getCashEquivalentForBitcoin(amount: number, macro: GameState['macro']): number {
    if (macro.monetaryStandard === 'bitcoin') return amount;
    return amount * macro.assetPrices.bitcoin;
}

function getShareValue(item: TradeItem, companies: GameState['companies']): number | null {
    if (!item.playerId) return null;

    const targetCompany = companies.get(item.playerId);
    if (!targetCompany) return null;

    return item.amount * targetCompany.sharePrice;
}

export function getTradeItemValue(
    item: TradeItem,
    macro: GameState['macro'],
    companies: GameState['companies']
): number | null {
    if (item.amount <= 0) return null;

    if (item.type === 'cash') return item.amount;
    if (item.type === 'bitcoin') return getCashEquivalentForBitcoin(item.amount, macro);
    if (item.type === 'shares') return getShareValue(item, companies);
    if (item.type === 'asset') return null;

    return null;
}

export function getTradeItemsValue(
    items: TradeItem[] | undefined,
    macro: GameState['macro'],
    companies: GameState['companies']
): number | null {
    if (!items || items.length === 0) return 0;

    let totalValue = 0;

    for (const item of items) {
        const itemValue = getTradeItemValue(item, macro, companies);
        if (itemValue == null) return null;
        totalValue += itemValue;
    }

    return totalValue;
}

export function isTradeFairForRecipient(
    offering: TradeItem[] | undefined,
    requesting: TradeItem[] | undefined,
    state: GameState,
    threshold: number
): boolean {
    const valueOfferedToRecipient = getTradeItemsValue(offering, state.macro, state.companies);
    if (valueOfferedToRecipient == null) return false;

    const valueRequestedFromRecipient = getTradeItemsValue(requesting, state.macro, state.companies);
    if (valueRequestedFromRecipient == null) return false;

    return valueOfferedToRecipient >= valueRequestedFromRecipient * threshold;
}
