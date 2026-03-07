import { v4 as uuidv4 } from 'uuid';
import type { Company, GameState, ProposalTerms } from '../../types';
import { addDays } from '../../utils/dateUtils';

export function executeAlliance(
    fromCompany: Company,
    toCompany: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const alliance = {
        id: uuidv4(),
        members: [fromCompany.id, toCompany.id],
        createdAt: new Date(gameState.currentDate),
        expiresAt: terms.allianceDuration
            ? addDays(new Date(gameState.currentDate), terms.allianceDuration)
            : null,
        sharedResearch: terms.sharedResearch || false,
        nonAggression: terms.nonAggression || false,
        tradeBenefits: terms.tradeBenefits || false
    };
    gameState.alliances.push(alliance);
}
