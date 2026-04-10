import type { Proposal, GameState, AcquisitionImpactReport } from '../../types';
import { executeAcquisition } from './acquisition';
import { executeStakePurchase } from './stakePurchase';
import { executeAlliance } from './alliance';
import { executeTrade } from './trade';
import { executePatentLicense, executeCrossLicense } from './license';
import { executeBusinessUnitSale } from './businessUnitSale';

export function executeProposal(proposal: Proposal, gameState: GameState): AcquisitionImpactReport | undefined {
    const fromCompany = gameState.companies.get(proposal.fromCompanyId);
    const toCompany = gameState.companies.get(proposal.toCompanyId);
    if (!fromCompany || !toCompany) {
        throw new Error(
            `Cannot execute proposal: companies not found for ${proposal.fromCompanyId}, ${proposal.toCompanyId}`
        );
    }
    switch (proposal.type) {
        case 'acquisition':
            return executeAcquisition(fromCompany, toCompany, proposal.terms, gameState);
        case 'stake_purchase':
            executeStakePurchase(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'alliance':
            executeAlliance(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'trade':
            executeTrade(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'patent_license':
            executePatentLicense(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'cross_license':
            executeCrossLicense(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'business_unit_sale':
            executeBusinessUnitSale(fromCompany, toCompany, proposal.terms, gameState);
            break;
    }
    return undefined;
}
