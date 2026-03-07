import type { GameState, Proposal, ProposalTerms, ProposalType } from '../types';
import { validateAcquisition } from './validation/acquisition';
import { validateStakePurchase } from './validation/stakePurchase';
import { validateAlliance } from './validation/alliance';
import { validateTrade } from './validation/trade';
import { validatePatentLicense } from './validation/patentLicense';
import { validateCrossLicense } from './validation/crossLicense';
import { validateBusinessUnitSale } from './validation/businessUnitSale';

export class DealValidator {
    /** Returns error message or null if valid. */
    static validateProposal(
        gameState: GameState,
        fromCompanyId: string,
        toCompanyId: string,
        type: ProposalType,
        terms: ProposalTerms
    ): string | null {
        const fromCompany = gameState.companies.get(fromCompanyId);
        const toCompany = gameState.companies.get(toCompanyId);
        if (!fromCompany || !toCompany) return 'Company not found';
        switch (type) {
            case 'acquisition':
                return validateAcquisition(terms, fromCompany, toCompany);
            case 'stake_purchase':
                return validateStakePurchase(terms, fromCompany, toCompany);
            case 'alliance':
                return validateAlliance(terms);
            case 'trade':
                return validateTrade(terms, fromCompany, toCompany, gameState.macro);
            case 'patent_license':
                return validatePatentLicense(terms, fromCompany, toCompany);
            case 'cross_license':
                return validateCrossLicense(terms, fromCompany, toCompany);
            case 'business_unit_sale':
                return validateBusinessUnitSale(terms, fromCompany, toCompany);
            default:
                return 'Unknown proposal type';
        }
    }

    /** Validate before accepting (state may have changed since offer). */
    static validateProposalForAcceptance(gameState: GameState, proposal: Proposal): string | null {
        return this.validateProposal(
            gameState,
            proposal.fromCompanyId,
            proposal.toCompanyId,
            proposal.type,
            proposal.terms
        );
    }
}
