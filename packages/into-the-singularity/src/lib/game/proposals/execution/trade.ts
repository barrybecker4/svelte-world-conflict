import type { Company, GameState, MacroState, ProposalTerms, TradeItem } from '../../types';
import { transferPortfolioBitcoinBetweenCompaniesForSupplyAccounting } from '#lib/game/company/btcSupplyAccounting.js';

function transferCash(from: Company, to: Company, amount: number): void {
    if (from.cash < amount) throw new Error('Insufficient cash for trade transfer');
    from.cash -= amount;
    to.cash += amount;
}

function transferBitcoin(from: Company, to: Company, amount: number, macro?: MacroState): void {
    if (macro?.monetaryStandard === 'bitcoin') {
        if (from.cash < amount) throw new Error('Insufficient bitcoin for trade transfer');
        from.cash -= amount;
        to.cash += amount;
    } else {
        if (from.portfolio.bitcoin < amount) throw new Error('Insufficient bitcoin for trade transfer');
        from.portfolio.bitcoin -= amount;
        to.portfolio.bitcoin += amount;
        transferPortfolioBitcoinBetweenCompaniesForSupplyAccounting(from, to, amount);
    }
}

function transferShares(from: Company, to: Company, playerId: string, amount: number): void {
    const current = from.portfolio.player_companies.get(playerId) || 0;
    if (current < amount) throw new Error('Insufficient shares for trade transfer');
    from.portfolio.player_companies.set(playerId, current - amount);
    const toCurrent = to.portfolio.player_companies.get(playerId) || 0;
    to.portfolio.player_companies.set(playerId, toCurrent + amount);
}

function transferItem(item: TradeItem, from: Company, to: Company, macro?: MacroState): void {
    switch (item.type) {
        case 'cash':
            transferCash(from, to, item.amount);
            break;
        case 'bitcoin':
            transferBitcoin(from, to, item.amount, macro);
            break;
        case 'shares':
            if (!item.playerId) throw new Error('Share transfer requires playerId');
            transferShares(from, to, item.playerId, item.amount);
            break;
        case 'asset':
            throw new Error('Asset transfers not implemented');
    }
}

export function executeTrade(
    fromCompany: Company,
    toCompany: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const macro = gameState.macro;
    if (terms.offering) {
        for (const item of terms.offering) {
            transferItem(item, fromCompany, toCompany, macro);
        }
    }
    if (terms.requesting) {
        for (const item of terms.requesting) {
            transferItem(item, toCompany, fromCompany, macro);
        }
    }
}
