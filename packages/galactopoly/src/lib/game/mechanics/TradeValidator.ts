/**
 * Trade Validator
 * Validates trade offers and trade acceptance
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';

export class TradeValidator {
    /**
     * Validate that a player owns all properties in a list
     */
    private static validatePropertyOwnership(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyIds: number[],
        playerName: string
    ): string | null {
        const ownedProps = state.getPlayerProperties(playerSlot);
        for (const propId of propertyIds) {
            if (!ownedProps.includes(propId)) {
                return `${playerName} does not own all properties they are offering`;
            }
        }
        return null;
    }

    /**
     * Validate that properties don't have buildings
     */
    private static validateNoBuildings(
        state: GalactopolyGameState,
        propertyIds: number[],
        playerName: string
    ): string | null {
        for (const propId of propertyIds) {
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) {
                return `Cannot trade properties with buildings. ${playerName} must sell buildings first.`;
            }
        }
        return null;
    }

    /**
     * Validate that properties are not mortgaged
     */
    private static validateNotMortgaged(
        state: GalactopolyGameState,
        propertyIds: number[],
        playerName: string
    ): string | null {
        for (const propId of propertyIds) {
            if (state.isPropertyMortgaged(propId)) {
                return `Cannot trade mortgaged properties. ${playerName} must unmortgage first.`;
            }
        }
        return null;
    }

    /**
     * Validate that a player can afford a money amount
     */
    private static validateCanAfford(
        state: GalactopolyGameState,
        playerSlot: number,
        amount: number,
        errorMessage: string
    ): string | null {
        if (amount > 0 && !state.canAfford(playerSlot, amount)) {
            return errorMessage;
        }
        return null;
    }

    /**
     * Validate a trade offer (for creation)
     */
    static validateTradeOffer(
        state: GalactopolyGameState,
        initiatorSlot: number,
        recipientSlot: number,
        initiatorProperties: number[],
        recipientProperties: number[],
        initiatorMoney: number,
        recipientMoney: number
    ): string | null {
        // Validate players exist and are not eliminated
        const initiator = state.getPlayerBySlot(initiatorSlot);
        const recipient = state.getPlayerBySlot(recipientSlot);

        if (!initiator || !recipient) {
            return 'Invalid player';
        }

        if (state.isPlayerEliminated(initiatorSlot) || state.isPlayerEliminated(recipientSlot)) {
            return 'Cannot trade with eliminated player';
        }

        if (initiatorSlot === recipientSlot) {
            return 'Cannot trade with yourself';
        }

        // Validate initiator properties
        const initiatorOwnershipError = this.validatePropertyOwnership(
            state,
            initiatorSlot,
            initiatorProperties,
            'You'
        );
        if (initiatorOwnershipError) {
            return initiatorOwnershipError;
        }

        const initiatorBuildingsError = this.validateNoBuildings(state, initiatorProperties, 'You');
        if (initiatorBuildingsError) {
            return initiatorBuildingsError;
        }

        const initiatorMortgagedError = this.validateNotMortgaged(state, initiatorProperties, 'You');
        if (initiatorMortgagedError) {
            return initiatorMortgagedError;
        }

        // Validate recipient properties
        const recipientOwnershipError = this.validatePropertyOwnership(
            state,
            recipientSlot,
            recipientProperties,
            'Recipient'
        );
        if (recipientOwnershipError) {
            return recipientOwnershipError;
        }

        const recipientBuildingsError = this.validateNoBuildings(state, recipientProperties, 'Recipient');
        if (recipientBuildingsError) {
            return recipientBuildingsError;
        }

        const recipientMortgagedError = this.validateNotMortgaged(state, recipientProperties, 'Recipient');
        if (recipientMortgagedError) {
            return recipientMortgagedError;
        }

        // Validate money
        const initiatorMoneyError = this.validateCanAfford(
            state,
            initiatorSlot,
            initiatorMoney,
            'Insufficient credits to make this offer'
        );
        if (initiatorMoneyError) {
            return initiatorMoneyError;
        }

        const recipientMoneyError = this.validateCanAfford(
            state,
            recipientSlot,
            recipientMoney,
            'Recipient cannot afford the money they are offering'
        );
        if (recipientMoneyError) {
            return recipientMoneyError;
        }

        return null;
    }

    /**
     * Validate a trade for acceptance (re-validate since properties might have changed)
     */
    static validateTradeForAcceptance(
        state: GalactopolyGameState,
        initiatorSlot: number,
        recipientSlot: number,
        initiatorProperties: number[],
        recipientProperties: number[],
        initiatorMoney: number,
        recipientMoney: number
    ): string | null {
        // Validate initiator properties
        const initiatorOwnershipError = this.validatePropertyOwnership(
            state,
            initiatorSlot,
            initiatorProperties,
            'Initiator'
        );
        if (initiatorOwnershipError) {
            return initiatorOwnershipError.replace(
                'does not own all properties they are offering',
                'no longer owns all offered properties'
            );
        }

        const initiatorBuildingsError = this.validateNoBuildings(state, initiatorProperties, 'Initiator');
        if (initiatorBuildingsError) {
            return 'Initiator has buildings on offered properties';
        }

        const initiatorMortgagedError = this.validateNotMortgaged(state, initiatorProperties, 'Initiator');
        if (initiatorMortgagedError) {
            return 'Initiator has mortgaged properties in trade';
        }

        // Validate recipient properties
        const recipientOwnershipError = this.validatePropertyOwnership(
            state,
            recipientSlot,
            recipientProperties,
            'Recipient'
        );
        if (recipientOwnershipError) {
            return recipientOwnershipError.replace(
                'does not own all properties they are offering',
                'no longer owns all offered properties'
            );
        }

        const recipientBuildingsError = this.validateNoBuildings(state, recipientProperties, 'Recipient');
        if (recipientBuildingsError) {
            return 'Recipient has buildings on offered properties';
        }

        const recipientMortgagedError = this.validateNotMortgaged(state, recipientProperties, 'Recipient');
        if (recipientMortgagedError) {
            return 'Recipient has mortgaged properties in trade';
        }

        // Validate money
        if (initiatorMoney > 0 && !state.canAfford(initiatorSlot, initiatorMoney)) {
            return 'Initiator cannot afford the money in this trade';
        }

        if (recipientMoney > 0 && !state.canAfford(recipientSlot, recipientMoney)) {
            return 'Recipient cannot afford the money in this trade';
        }

        return null;
    }
}
