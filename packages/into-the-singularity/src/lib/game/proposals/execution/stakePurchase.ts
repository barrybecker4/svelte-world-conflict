import type { Company, GameState, ProposalTerms } from '../../types';

export function executeStakePurchase(
    buyer: Company,
    target: Company,
    terms: ProposalTerms,
    _gameState: GameState
): void {
    const sharesRequested = terms.sharesRequested || 0;
    const pricePerShare = terms.pricePerShare || target.sharePrice;
    const totalCost = sharesRequested * pricePerShare;
    if (buyer.cash < totalCost) throw new Error('Buyer does not have enough cash');
    buyer.cash -= totalCost;
    target.cash += totalCost;
    const currentShares = buyer.portfolio.player_companies.get(target.founderId) || 0;
    buyer.portfolio.player_companies.set(target.founderId, currentShares + sharesRequested);
}
