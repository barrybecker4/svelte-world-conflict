import type { Company, MacroState, ProposalTerms, TradeItem } from '../../types';

function validateCashItem(amount: number, company: Company, senderPays: boolean): string | null {
    if (amount < 0) return 'Cash amount cannot be negative';
    if (senderPays && company.cash < amount) return 'Company does not have enough cash';
    return null;
}

function validateBitcoinItem(amount: number, company: Company, senderPays: boolean, macro?: MacroState): string | null {
    if (amount < 0) return 'Bitcoin amount cannot be negative';
    if (!senderPays) return null;
    if (macro?.monetaryStandard === 'bitcoin') {
        if (company.cash < amount) return 'Company does not have enough bitcoin';
    } else if ((company.portfolio.bitcoin ?? 0) < amount) {
        return 'Company does not have enough bitcoin';
    }
    return null;
}

function validateSharesItem(
    amount: number,
    playerId: string | undefined,
    company: Company,
    senderPays: boolean
): string | null {
    if (amount < 0) return 'Share amount cannot be negative';
    if (amount > 0 && !playerId) return 'Share transfer requires playerId';
    if (playerId && senderPays) {
        const current = company.portfolio.player_companies.get(playerId) ?? 0;
        if (current < amount) return 'Company does not have enough shares';
    }
    return null;
}

function validateTradeItem(item: TradeItem, company: Company, senderPays: boolean, macro?: MacroState): string | null {
    switch (item.type) {
        case 'cash':
            return validateCashItem(item.amount, company, senderPays);
        case 'bitcoin':
            return validateBitcoinItem(item.amount, company, senderPays, macro);
        case 'shares':
            return validateSharesItem(item.amount, item.playerId, company, senderPays);
        case 'asset':
            return 'Asset trades are not supported';
    }
}

export function validateTrade(terms: ProposalTerms, from: Company, to: Company, macro: MacroState): string | null {
    if (terms.offering) {
        for (const item of terms.offering) {
            const err = validateTradeItem(item, from, true, macro);
            if (err) return err;
        }
    }
    if (terms.requesting) {
        for (const item of terms.requesting) {
            const err = validateTradeItem(item, to, true, macro);
            if (err) return err;
        }
    }
    return null;
}
