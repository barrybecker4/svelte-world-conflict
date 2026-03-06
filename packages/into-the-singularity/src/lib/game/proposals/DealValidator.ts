/**
 * Validates proposal terms per deal type before create or accept.
 */

import type { GameState, MacroState, Proposal, ProposalTerms, ProposalType, Company, TradeItem } from '../types';
import { getMilestone } from '../techTree/techTreeMilestones';
import { getPatent } from '../patents/patents';

function hasLicensable(company: Company, id: string): boolean {
    if (company.techState.unlockedMilestones.includes(id)) return true;
    if (company.techState.unlockedPatents?.includes(id)) return true;
    return false;
}

function isValidLicensableId(id: string): boolean {
    return getMilestone(id) !== undefined || getPatent(id) !== undefined;
}

function validateLicensableIdList(
    company: Company,
    ids: string[],
    roleLabel: string,
    duplicateError: string
): string | null {
    const seen = new Set<string>();
    for (const id of ids) {
        if (seen.has(id)) return duplicateError;
        seen.add(id);
        if (!isValidLicensableId(id)) return `Invalid patent or milestone id: ${id}`;
        if (!hasLicensable(company, id)) {
            return `${roleLabel} does not own patent or milestone: ${id}`;
        }
    }
    return null;
}

function getCrossLicenseFeeFromInitiator(terms: ProposalTerms): number {
    return terms.crossLicenseFeeFromInitiator ?? terms.licenseFee ?? 0;
}

function getCrossLicenseFeeFromRecipient(terms: ProposalTerms): number {
    return terms.crossLicenseFeeFromRecipient ?? 0;
}

export class DealValidator {
    /**
     * Validate proposal terms when creating a new proposal.
     * Returns error message or null if valid.
     */
    static validateProposal(
        gameState: GameState,
        fromCompanyId: string,
        toCompanyId: string,
        type: ProposalType,
        terms: ProposalTerms
    ): string | null {
        const fromCompany = gameState.companies.get(fromCompanyId);
        const toCompany = gameState.companies.get(toCompanyId);
        if (!fromCompany || !toCompany) {
            return 'Company not found';
        }

        switch (type) {
            case 'acquisition':
                return this.validateAcquisition(terms, fromCompany, toCompany);
            case 'stake_purchase':
                return this.validateStakePurchase(terms, fromCompany, toCompany);
            case 'alliance':
                return this.validateAlliance(terms);
            case 'trade':
                return this.validateTrade(terms, fromCompany, toCompany, gameState.macro);
            case 'patent_license':
                return this.validatePatentLicense(terms, fromCompany, toCompany);
            case 'cross_license':
                return this.validateCrossLicense(terms, fromCompany, toCompany);
            case 'business_unit_sale':
                return this.validateBusinessUnitSale(terms, fromCompany, toCompany);
            default:
                return 'Unknown proposal type';
        }
    }

    /**
     * Validate proposal before accepting (e.g. state may have changed since offer).
     */
    static validateProposalForAcceptance(gameState: GameState, proposal: Proposal): string | null {
        return this.validateProposal(
            gameState,
            proposal.fromCompanyId,
            proposal.toCompanyId,
            proposal.type,
            proposal.terms
        );
    }

    private static validateAcquisition(terms: ProposalTerms, acquirer: Company, target: Company): string | null {
        const price = terms.acquisitionPrice ?? 0;
        if (price <= 0) return 'Acquisition price must be positive';
        const stockVsCash = terms.stockVsCash ?? 0;
        if (stockVsCash < 0 || stockVsCash > 1) return 'Stock vs cash must be between 0 and 1';
        const cashPortion = price * (1 - stockVsCash);
        if (cashPortion > 0 && acquirer.cash < cashPortion) {
            return 'Acquirer does not have enough cash';
        }
        if (target.status !== 'active') return 'Target company is not active';
        return null;
    }

    private static validateStakePurchase(terms: ProposalTerms, buyer: Company, target: Company): string | null {
        const shares = terms.sharesRequested ?? 0;
        if (shares <= 0) return 'Shares requested must be positive';
        const pricePerShare = terms.pricePerShare ?? target.sharePrice;
        const total = shares * pricePerShare;
        if (buyer.cash < total) return 'Buyer does not have enough cash';
        if (shares > target.sharesOutstanding) return 'Shares requested exceed shares outstanding';
        if (target.status !== 'active') return 'Target company is not active';
        return null;
    }

    private static validateAlliance(terms: ProposalTerms): string | null {
        return null;
    }

    private static validateTrade(terms: ProposalTerms, from: Company, to: Company, macro: MacroState): string | null {
        if (terms.offering) {
            for (const item of terms.offering) {
                const err = this.validateTradeItem(item, from, true, macro);
                if (err) return err;
            }
        }
        if (terms.requesting) {
            for (const item of terms.requesting) {
                const err = this.validateTradeItem(item, to, false, macro);
                if (err) return err;
            }
        }
        return null;
    }

    private static validateTradeItem(
        item: TradeItem,
        company: Company,
        isOffering: boolean,
        macro?: MacroState
    ): string | null {
        switch (item.type) {
            case 'cash':
                if (item.amount < 0) return 'Cash amount cannot be negative';
                if (isOffering && company.cash < item.amount) {
                    return 'Company does not have enough cash';
                }
                break;
            case 'bitcoin':
                if (item.amount < 0) return 'Bitcoin amount cannot be negative';
                if (isOffering) {
                    if (macro?.monetaryStandard === 'bitcoin') {
                        if (company.cash < item.amount) {
                            return 'Company does not have enough bitcoin';
                        }
                    } else if ((company.portfolio.bitcoin ?? 0) < item.amount) {
                        return 'Company does not have enough bitcoin';
                    }
                }
                break;
            case 'shares':
                if (item.amount < 0) return 'Share amount cannot be negative';
                if (item.playerId && isOffering) {
                    const current = company.portfolio.player_companies.get(item.playerId) ?? 0;
                    if (current < item.amount) return 'Company does not have enough shares';
                }
                break;
            default:
                break;
        }
        return null;
    }

    private static validatePatentLicense(terms: ProposalTerms, licensor: Company, licensee: Company): string | null {
        const ids = terms.licensesFromInitiator ?? [];
        if (ids.length === 0) return 'At least one patent or milestone must be offered for license';
        const err = validateLicensableIdList(licensor, ids, 'Licensor', 'Duplicate item in license list');
        if (err) return err;
        const fee = terms.licenseFee ?? 0;
        if (fee < 0) return 'License fee cannot be negative';
        if (fee > 0 && licensee.cash < fee) return 'Licensee does not have enough cash';
        return null;
    }

    private static validateCrossLicense(terms: ProposalTerms, from: Company, to: Company): string | null {
        const fromIds = terms.licensesFromInitiator ?? [];
        const toIds = terms.licensesFromRecipient ?? [];
        if (fromIds.length === 0 && toIds.length === 0) {
            return 'Cross-license must include at least one patent or milestone from either side';
        }
        const errFrom = validateLicensableIdList(from, fromIds, 'Initiator', 'Duplicate item in initiator license list');
        if (errFrom) return errFrom;
        const errTo = validateLicensableIdList(to, toIds, 'Recipient', 'Duplicate item in recipient license list');
        if (errTo) return errTo;

        const initiatorFee = getCrossLicenseFeeFromInitiator(terms);
        const recipientFee = getCrossLicenseFeeFromRecipient(terms);

        if (initiatorFee < 0 || recipientFee < 0) {
            return 'Cross-license fee cannot be negative';
        }
        if (initiatorFee > 0 && from.cash < initiatorFee) {
            return 'You do not have enough cash for your fee contribution';
        }
        if (recipientFee > 0 && to.cash < recipientFee) {
            return 'Recipient does not have enough cash for their fee contribution';
        }
        return null;
    }

    private static validateBusinessUnitSale(terms: ProposalTerms, buyer: Company, seller: Company): string | null {
        const revenueShare = terms.revenueSharePercent ?? 0;
        const workforceShare = terms.workforceSharePercent ?? 0;
        if (revenueShare < 0 || revenueShare > 100) {
            return 'Revenue share percent must be between 0 and 100';
        }
        if (workforceShare < 0 || workforceShare > 100) {
            return 'Workforce share percent must be between 0 and 100';
        }
        if (revenueShare === 0 && workforceShare === 0) {
            return 'Must specify at least revenue or workforce share';
        }
        const price = terms.businessUnitPrice ?? 0;
        if (price < 0) return 'Business unit price cannot be negative';
        if (buyer.cash < price) return 'Buyer does not have enough cash';
        if (seller.status !== 'active') return 'Seller company is not active';
        return null;
    }
}
