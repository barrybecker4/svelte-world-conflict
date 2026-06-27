import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import type { Player, Card, MovementReplay } from '$lib/game/entities/gameTypes';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler, type LandingAction } from '$lib/game/mechanics/LandingHandler';
import { wouldPassHyperwarp, calculateSpacesBetween } from '$lib/game/constants/movementOrder';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { JailManager } from '$lib/game/mechanics/JailManager';
import { BuildingManager } from '$lib/game/mechanics/BuildingManager';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { getPropertyByAnyType, getPropertyName } from '$lib/game/mechanics/propertyUtils';
import { formatCredits } from '$lib/utils/formatUtils';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '$lib/utils/logMessageUtils';
import { createPlayerEvent, type PlayerEventPayload } from '$lib/game/utils/playerEventFactory';
import { processAutomaticLandingActions } from '$lib/game/utils/landingProcessing';
import {
    createMovementReplay,
    createGoToPrisonReplays,
    addReplayToState,
    type DiceRoll
} from '$lib/game/utils/movementReplayUtils';
import { AiAuctionStrategy } from '$lib/game/ai/AiAuctionStrategy';
import type {
    ApplyGalactopolyResult,
    GalactopolyAction,
    GalactopolyActionPresentation
} from './types';

function emptyPresentation(): GalactopolyActionPresentation {
    return {};
}

function requirePlayer(gs: GalactopolyGameState, playerSlot: number): Player {
    const player = gs.getPlayerBySlot(playerSlot);
    if (!player) {
        throw new Error('Player not found');
    }
    return player;
}

function requireCurrentTurn(gs: GalactopolyGameState, playerSlot: number): void {
    if (gs.currentPlayerSlot !== playerSlot) {
        throw new Error('Not your turn');
    }
}

function requireNotEliminated(gs: GalactopolyGameState, playerSlot: number): void {
    if (gs.isPlayerEliminated(playerSlot)) {
        throw new Error('Player is already eliminated');
    }
}

function processAiAuctionBids(gs: GalactopolyGameState, playerEvents: PlayerEventPayload[]): void {
    const aiResult = AiAuctionStrategy.processAiAuctionBids(gs);
    for (const event of aiResult.events) {
        playerEvents.push(
            createPlayerEvent(
                event.playerSlot,
                event.playerName,
                event.playerToken,
                event.type,
                event.message
            )
        );
    }
    if (AuctionManager.checkOnlyOnePlayerRemaining(gs)) {
        AuctionManager.endAuction(gs);
    }
}

function calculateAdjustedPrice(gs: GalactopolyGameState, propertyId: number): number {
    const basePrice = PropertyManager.getPropertyPrice(propertyId);
    const multiplier = gs.state.settings?.planetsCostMultiple || 1;
    return Math.floor(basePrice * multiplier);
}

function createPurchaseEvents(
    player: Player,
    playerSlot: number,
    propertyName: string,
    price: number,
    setCompletion: { completed: boolean; setName?: string },
    propertyId?: number
): PlayerEventPayload[] {
    const events: PlayerEventPayload[] = [];
    let message = `${formatPlayerNameForLog(player.name, playerSlot)} buys ${formatPropertyNameForLog(propertyName, propertyId)} for ${formatCredits(price)}`;

    if (setCompletion.completed && setCompletion.setName) {
        message = `${message} and completes the <strong>${setCompletion.setName}</strong> set!`;
    }

    events.push(createPlayerEvent(playerSlot, player.name, player.token, 'buy-property', message));

    if (setCompletion.completed) {
        events.push(createPlayerEvent(playerSlot, player.name, player.token, 'complete-set', message));
    }

    return events;
}

function formatTradeMessage(
    initiatorName: string,
    initiatorSlot: number,
    recipientName: string,
    recipientSlot: number,
    initiatorProperties: number[],
    recipientProperties: number[],
    initiatorMoney: number,
    recipientMoney: number
): string {
    const initiatorProps = initiatorProperties.map(getPropertyName).join(', ') || 'nothing';
    const recipientProps = recipientProperties.map(getPropertyName).join(', ') || 'nothing';
    const initiatorMoneyStr = initiatorMoney > 0 ? formatCredits(initiatorMoney) : 'nothing';
    const recipientMoneyStr = recipientMoney > 0 ? formatCredits(recipientMoney) : 'nothing';

    return `${formatPlayerNameForLog(initiatorName, initiatorSlot)} offers to trade ${initiatorProps}${initiatorMoney > 0 ? ` and ${initiatorMoneyStr}` : ''} for ${formatPlayerNameForLog(recipientName, recipientSlot)}'s ${recipientProps}${recipientMoney > 0 ? ` and ${recipientMoneyStr}` : ''}`;
}

// --- Roll helpers (from roll/+server.ts) ---

function validateDiceRoll(gs: GalactopolyGameState, playerSlot: number): void {
    const canRollAgain =
        gs.state.lastDiceRoll?.isDoubles && gs.state.doublesCount > 0 && gs.state.doublesCount < 3;

    if (gs.state.hasRolled && !canRollAgain) {
        throw new Error('Already rolled this turn');
    }

    if (gs.isPlayerInJail(playerSlot)) {
        throw new Error('Player is in jail. Use jail action endpoint.');
    }
}

function handleTripleDoubles(
    gs: GalactopolyGameState,
    playerSlot: number
): {
    newPosition: number;
    isDiagonal: boolean;
    landingAction: LandingAction;
} {
    gs.putPlayerInJail(playerSlot);
    gs.state.doublesCount = 0;
    gs.state.hasRolled = true;

    const newPosition = 0;
    gs.setPlayerPosition(playerSlot, newPosition);

    return {
        newPosition,
        isDiagonal: true,
        landingAction: {
            type: 'go-to-jail',
            space: gs.getBoardSpaceAtPosition(0),
            message: 'Doubles rolled 3 times - Go to Prison'
        }
    };
}

function handleGoToPrisonSpace(
    gs: GalactopolyGameState,
    playerSlot: number,
    landedPosition: number
): {
    newPosition: number;
    isDiagonal: boolean;
    goToPrisonPosition: number;
    landingAction: LandingAction;
} {
    gs.putPlayerInJail(playerSlot);
    gs.state.hasRolled = true;
    gs.state.doublesCount = 0;

    const prisonPosition = 0;
    gs.setPlayerPosition(playerSlot, prisonPosition);

    return {
        newPosition: prisonPosition,
        isDiagonal: true,
        goToPrisonPosition: landedPosition,
        landingAction: {
            type: 'go-to-jail',
            space: gs.getBoardSpaceAtPosition(0)
        }
    };
}

function handleNormalMovement(
    gs: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll,
    oldPosition: number,
    newPosition: number
): {
    newPosition: number;
    passedHyperwarp: boolean;
    landingAction: LandingAction;
} {
    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const landingAction = LandingHandler.handleLanding(gs, playerSlot, newPosition, roll.total);
    landingAction.passedHyperwarp = passedHyperwarp;

    if (!roll.isDoubles || gs.state.doublesCount >= 3) {
        gs.state.hasRolled = true;
    }

    return {
        newPosition,
        passedHyperwarp,
        landingAction
    };
}

function handlePlayerMovement(
    gs: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll,
    oldPosition: number
): {
    newPosition: number;
    isDiagonal: boolean;
    goToPrisonPosition: number | null;
    landingAction: LandingAction | null;
    passedHyperwarp: boolean;
} {
    if (DiceRoller.checkTripleDoubles(gs, roll.isDoubles ?? false)) {
        const result = handleTripleDoubles(gs, playerSlot);
        return {
            ...result,
            goToPrisonPosition: null,
            passedHyperwarp: false
        };
    }

    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const newPosition = gs.movePlayer(playerSlot, roll.total);

    const space = gs.getBoardSpaceAtPosition(newPosition);
    if (space?.type === 'go-to-prison') {
        const result = handleGoToPrisonSpace(gs, playerSlot, newPosition);
        return {
            ...result,
            passedHyperwarp
        };
    }

    const result = handleNormalMovement(gs, playerSlot, roll, oldPosition, newPosition);
    return {
        ...result,
        isDiagonal: false,
        goToPrisonPosition: null
    };
}

function applyRoll(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    validateDiceRoll(gs, playerSlot);

    const roll = DiceRoller.roll(gs);
    gs.state.lastDiceRoll = roll;

    const oldPosition = gs.getPlayerPosition(playerSlot);
    const movementResult = handlePlayerMovement(gs, playerSlot, roll, oldPosition);
    const player = requirePlayer(gs, playerSlot);
    const playerEvents: PlayerEventPayload[] = [];

    const movementReplays: MovementReplay[] = [];
    if (movementResult.isDiagonal && movementResult.goToPrisonPosition !== null) {
        movementReplays.push(
            ...createGoToPrisonReplays(
                gs.gameId,
                playerSlot,
                oldPosition,
                movementResult.goToPrisonPosition,
                roll
            )
        );
    } else {
        movementReplays.push(
            createMovementReplay(
                gs.gameId,
                playerSlot,
                oldPosition,
                movementResult.newPosition,
                movementResult.isDiagonal ? 0 : roll.total,
                movementResult.isDiagonal,
                roll
            )
        );
    }

    addReplayToState(gs, movementReplays);

    const processedAction = processAutomaticLandingActions(gs, playerSlot, movementResult.landingAction);

    if (movementResult.landingAction?.type === 'go-to-jail') {
        const reason =
            movementResult.goToPrisonPosition !== null
                ? ' (landed on Go to Interstellar Prison)'
                : ' (rolled three doubles)';
        playerEvents.push(
            createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'jail-action',
                `${formatPlayerNameForLog(player.name, playerSlot)} was sent to Interstellar Prison${reason}`
            )
        );
    }

    if (processedAction?.playerEvent) {
        playerEvents.push(processedAction.playerEvent);
    }

    if (roll.isDoubles) {
        playerEvents.push(
            createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'roll-doubles',
                `${formatPlayerNameForLog(player.name, playerSlot)} rolls doubles (${roll.die1} and ${roll.die2})`
            )
        );
    }

    return {
        presentation: {
            movementReplays,
            playerEvents: playerEvents.length > 0 ? playerEvents : undefined,
            landingAction: movementResult.landingAction,
            rollResult: {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total,
                isDoubles: roll.isDoubles ?? false
            },
            passedHyperwarp: movementResult.passedHyperwarp
        }
    };
}

// --- Jail helpers (from jail-action/+server.ts) ---

function executeJailAction(
    gs: GalactopolyGameState,
    playerSlot: number,
    action: 'pay' | 'use-card' | 'roll-doubles'
): ReturnType<
    typeof JailManager.payToGetOut | typeof JailManager.useGetOutOfJailCard | typeof JailManager.rollDoubles
> {
    if (action === 'pay') {
        return JailManager.payToGetOut(gs, playerSlot);
    }
    if (action === 'use-card') {
        const result = JailManager.useGetOutOfJailCard(gs, playerSlot);
        gs.state.hasRolled = false;
        return result;
    }
    if (action === 'roll-doubles') {
        return JailManager.rollDoubles(gs, playerSlot);
    }
    throw new Error('Invalid jail action');
}

function handlePostJailGoToPrison(
    gs: GalactopolyGameState,
    playerSlot: number,
    oldPosition: number,
    landedPosition: number,
    roll: DiceRoll
): {
    landingAction: LandingAction;
    movementReplays: ReturnType<typeof createGoToPrisonReplays>;
    passedHyperwarp: boolean;
} {
    gs.putPlayerInJail(playerSlot);
    gs.state.hasRolled = true;
    gs.state.doublesCount = 0;

    const prisonPosition = 0;
    gs.setPlayerPosition(playerSlot, prisonPosition);

    const movementReplays = createGoToPrisonReplays(gs.gameId, playerSlot, oldPosition, landedPosition, roll);

    return {
        landingAction: {
            type: 'go-to-jail',
            space: gs.getBoardSpaceAtPosition(0)
        },
        movementReplays,
        passedHyperwarp: wouldPassHyperwarp(oldPosition, roll.total)
    };
}

function handlePostJailNormalLanding(
    gs: GalactopolyGameState,
    playerSlot: number,
    oldPosition: number,
    newPosition: number,
    roll: DiceRoll
): {
    landingAction: LandingAction;
    movementReplays: ReturnType<typeof createMovementReplay>[];
    passedHyperwarp: boolean;
} {
    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const landingAction = LandingHandler.handleLanding(gs, playerSlot, newPosition, roll.total);
    landingAction.passedHyperwarp = passedHyperwarp;
    gs.state.hasRolled = true;

    const movementReplay = createMovementReplay(gs.gameId, playerSlot, oldPosition, newPosition, roll.total, false, roll);

    return {
        landingAction,
        movementReplays: [movementReplay],
        passedHyperwarp
    };
}

function handlePostJailMovement(
    gs: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll
): {
    landingAction: LandingAction | null;
    movementReplays: ReturnType<typeof createMovementReplay | typeof createGoToPrisonReplays>[];
    passedHyperwarp: boolean;
} {
    const oldPosition = gs.getPlayerPosition(playerSlot);
    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const newPosition = gs.movePlayer(playerSlot, roll.total);

    const space = gs.getBoardSpaceAtPosition(newPosition);
    if (space?.type === 'go-to-prison') {
        return handlePostJailGoToPrison(gs, playerSlot, oldPosition, newPosition, roll);
    }

    return handlePostJailNormalLanding(gs, playerSlot, oldPosition, newPosition, roll);
}

function applyJailAction(
    gs: GalactopolyGameState,
    playerSlot: number,
    action: 'pay' | 'use-card' | 'roll-doubles'
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const player = requirePlayer(gs, playerSlot);

    const jailResult = executeJailAction(gs, playerSlot, action);
    if (!jailResult.success && jailResult.error) {
        throw new Error(jailResult.error);
    }

    const stillInJail = gs.isPlayerInJail(playerSlot);
    const success = action === 'roll-doubles' ? !stillInJail : true;

    let landingAction: LandingAction | null = null;
    let movementReplays: MovementReplay[] = [];
    let passedHyperwarp = false;
    const playerEvents: PlayerEventPayload[] = [];

    const jailRoll = 'roll' in jailResult ? jailResult.roll : undefined;

    if (!stillInJail && jailRoll) {
        const movementResult = handlePostJailMovement(gs, playerSlot, jailRoll);
        landingAction = movementResult.landingAction;
        movementReplays = movementResult.movementReplays.flat();
        passedHyperwarp = movementResult.passedHyperwarp;

        if (landingAction?.type === 'go-to-jail') {
            playerEvents.push(
                createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'jail-action',
                    `${formatPlayerNameForLog(player.name, playerSlot)} was sent to Interstellar Prison (landed on Go to Interstellar Prison)`
                )
            );
        }

        addReplayToState(gs, movementReplays);

        const processedAction = processAutomaticLandingActions(gs, playerSlot, landingAction);
        if (processedAction?.playerEvent) {
            playerEvents.push(processedAction.playerEvent);
        }
    }

    const rollResult = jailResult as {
        isDoubles?: boolean;
        forcedPayment?: boolean;
        roll?: { total: number };
    };
    const jailRollMessage =
        rollResult.forcedPayment && rollResult.roll
            ? `${formatPlayerNameForLog(player.name, playerSlot)} failed to roll doubles on third try. They pay $50 and move ${rollResult.roll.total}`
            : success
              ? `${formatPlayerNameForLog(player.name, playerSlot)} rolls doubles and gets out of jail`
              : `${formatPlayerNameForLog(player.name, playerSlot)} attempts to roll doubles`;

    const tryActionLabel =
        action === 'pay' ? 'paying fine' : action === 'use-card' ? 'using card' : 'rolling dice';

    const orderedEvents: PlayerEventPayload[] = [
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'jail-action',
            `${formatPlayerNameForLog(player.name, playerSlot)} tries to get out of prison (${tryActionLabel})`
        ),
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'jail-action',
            action === 'pay'
                ? `${formatPlayerNameForLog(player.name, playerSlot)} pays 50 credits to get out of jail`
                : action === 'use-card'
                  ? `${formatPlayerNameForLog(player.name, playerSlot)} uses a Get Out of Jail Free card`
                  : jailRollMessage
        )
    ];

    if (!stillInJail) {
        orderedEvents.push(
            createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'jail-action',
                `${formatPlayerNameForLog(player.name, playerSlot)} successfully got out of prison (${tryActionLabel})`
            )
        );
    }

    orderedEvents.push(...playerEvents);
    playerEvents.length = 0;
    playerEvents.push(...orderedEvents);

    return {
        presentation: {
            movementReplays: movementReplays.length > 0 ? movementReplays : undefined,
            playerEvents,
            landingAction,
            passedHyperwarp
        },
        extra: {
            stillInJail,
            isDoubles: (jailResult as { isDoubles?: boolean }).isDoubles || false
        }
    };
}

function applyEndTurn(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);

    if (!TurnManager.canEndTurn(gs, playerSlot)) {
        const credits = gs.getPlayerCredits(playerSlot);
        if (credits < 0) {
            throw new Error('Cannot end turn with negative credits. You must recover or go bankrupt.');
        }
        throw new Error('Cannot end turn yet');
    }

    const playerEvents: PlayerEventPayload[] = [];
    const bankruptedSlots = TurnManager.checkAndAutoBankrupt(
        gs,
        GALACTOPOLY_CONSTANTS.NEGATIVE_CREDITS_TIMEOUT_MS
    );

    for (const slot of bankruptedSlots) {
        const bankruptedPlayer = gs.getPlayerBySlot(slot);
        if (bankruptedPlayer) {
            playerEvents.push(
                createPlayerEvent(
                    slot,
                    bankruptedPlayer.name,
                    bankruptedPlayer.token,
                    'bankrupt',
                    `${formatPlayerNameForLog(bankruptedPlayer.name, slot)} went bankrupt due to negative credits timeout and was eliminated.`
                )
            );
        }
    }

    TurnManager.checkAndEndGameIfNeeded(gs);

    if (gs.state.status === 'COMPLETED') {
        return {
            presentation: { playerEvents: playerEvents.length > 0 ? playerEvents : undefined }
        };
    }

    if (bankruptedSlots.includes(playerSlot)) {
        throw new Error('You were automatically bankrupted due to negative credits timeout');
    }

    if (gs.getPlayerCredits(playerSlot) >= 0) {
        gs.clearNegativeCreditsTimer(playerSlot);
    }

    TurnManager.advanceTurn(gs);
    TurnManager.checkAndEndGameIfNeeded(gs);

    return {
        presentation: { playerEvents: playerEvents.length > 0 ? playerEvents : undefined }
    };
}

function applyBuyProperty(gs: GalactopolyGameState, playerSlot: number, propertyId: number): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);

    const result = PropertyManager.buyProperty(gs, playerSlot, propertyId);
    if (!result.success) {
        throw new Error(result.error || 'Failed to buy property');
    }

    const player = requirePlayer(gs, playerSlot);
    const propertyName = getPropertyName(propertyId);
    const price = calculateAdjustedPrice(gs, propertyId);
    const setCompletion = PropertyManager.checkSetCompletion(gs, playerSlot, propertyId);
    const playerEvents = createPurchaseEvents(player, playerSlot, propertyName, price, setCompletion, propertyId);

    return {
        presentation: { playerEvents },
        extra: { setCompleted: setCompletion.completed }
    };
}

function applyDeclineProperty(gs: GalactopolyGameState, playerSlot: number, propertyId: number): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const player = requirePlayer(gs, playerSlot);
    const propertyName = getPropertyName(propertyId);

    const playerEvents: PlayerEventPayload[] = [
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'decline-property',
            `${formatPlayerNameForLog(player.name, playerSlot)} declines to buy ${formatPropertyNameForLog(propertyName, propertyId)}`
        )
    ];

    const auctionResult = AuctionManager.startAuction(gs, propertyId, playerSlot);
    if (!auctionResult.success || !auctionResult.auction) {
        throw new Error(auctionResult.error || 'Failed to start auction');
    }

    playerEvents.push(
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'auction-start',
            `Auction started for ${formatPropertyNameForLog(propertyName, propertyId)}! Starting bid: 1 credit`
        )
    );

    processAiAuctionBids(gs, playerEvents);

    return {
        presentation: { playerEvents },
        extra: { auction: gs.state.activeAuction }
    };
}

function applyPayRent(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    diceRoll?: number
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);

    const property = getPropertyByAnyType(propertyId);
    if (!property) {
        throw new Error('Invalid property ID');
    }

    const owner = gs.getPropertyOwner(propertyId);
    if (owner === undefined) {
        throw new Error('Property is not owned. It may have been sold or the game state may be out of sync.');
    }

    if (owner === playerSlot) {
        throw new Error('Cannot pay rent to yourself');
    }

    const rent = RentCalculator.calculateRent(gs, propertyId, owner, diceRoll);
    gs.forceSubtractCredits(playerSlot, rent);
    gs.addCredits(owner, rent);

    if (gs.getPlayerCredits(playerSlot) < 0) {
        gs.setNegativeCreditsTimer(playerSlot, Date.now());
    } else {
        gs.clearNegativeCreditsTimer(playerSlot);
    }

    const payer = requirePlayer(gs, playerSlot);
    const ownerPlayer = requirePlayer(gs, owner);
    const propertyName = getPropertyName(propertyId);
    const playerEvents = [
        createPlayerEvent(
            playerSlot,
            payer.name,
            payer.token,
            'pay-rent',
            `${formatPlayerNameForLog(payer.name, playerSlot)} pays ${formatPlayerNameForLog(ownerPlayer.name, owner)} ` +
                `${formatCredits(rent)} credits in rent for ${formatPropertyNameForLog(propertyName, propertyId)}`
        )
    ];

    return {
        presentation: { playerEvents },
        extra: { rent }
    };
}

function applyDrawCard(
    gs: GalactopolyGameState,
    playerSlot: number,
    cardType: 'random-events' | 'social-admin'
): ApplyGalactopolyResult {
    const card = CardManager.drawCard(gs, cardType);
    let result: ReturnType<typeof CardManager.executeCardAction> | null = null;

    if (card.action.type !== 'move' && card.action.type !== 'money' && card.action.type !== 'jail') {
        result = CardManager.executeCardAction(gs, playerSlot, card);
        if (!result.success) {
            throw new Error(result.error || 'Failed to execute card action');
        }

        if (card.action.type === 'repairs') {
            if (gs.getPlayerCredits(playerSlot) < 0) {
                gs.setNegativeCreditsTimer(playerSlot, Date.now());
            } else {
                gs.clearNegativeCreditsTimer(playerSlot);
            }
        }
    }

    const player = requirePlayer(gs, playerSlot);
    const playerEvents = [
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'draw-card',
            `${formatPlayerNameForLog(player.name, playerSlot)} draws <strong>${card.title}</strong>: ${card.description}`
        )
    ];

    return {
        presentation: { playerEvents },
        extra: { card, result }
    };
}

function applyExecuteCardAction(gs: GalactopolyGameState, playerSlot: number, card: Card): ApplyGalactopolyResult {
    if (card.action.type !== 'move' && card.action.type !== 'jail' && card.action.type !== 'money') {
        throw new Error('Card action is not a move, money, or jail action');
    }

    const currentPos = gs.getPlayerPosition(playerSlot);
    const result = CardManager.executeCardAction(gs, playerSlot, card);

    if (!result.success) {
        throw new Error(result.error || 'Failed to execute card action');
    }

    if (card.action.type === 'money') {
        if (gs.getPlayerCredits(playerSlot) < 0) {
            gs.setNegativeCreditsTimer(playerSlot, Date.now());
        } else {
            gs.clearNegativeCreditsTimer(playerSlot);
        }
    }

    let passedHyperwarp = false;
    if (card.action.type === 'move' && result.newPosition !== undefined) {
        if (card.action.targetSpace !== undefined || card.action.moveToNearest !== undefined) {
            const spaces = calculateSpacesBetween(currentPos, result.newPosition);
            passedHyperwarp = spaces > 0 && wouldPassHyperwarp(currentPos, spaces);
        } else if (card.action.value !== undefined && card.action.value > 0) {
            passedHyperwarp = wouldPassHyperwarp(currentPos, card.action.value);
        }
    }

    let landingAction: LandingAction | null = null;
    let newPosition = currentPos;
    let isDiagonal = false;
    const playerEvents: PlayerEventPayload[] = [];

    if (card.action.type === 'move' && result.newPosition !== undefined) {
        newPosition = result.newPosition;
        landingAction = LandingHandler.handleLanding(gs, playerSlot, newPosition);
    } else if (card.action.type === 'jail') {
        newPosition = 0;
        isDiagonal = true;
        landingAction = {
            type: 'go-to-jail',
            space: gs.getBoardSpaceAtPosition(0)
        };
        gs.state.hasRolled = true;
        gs.state.doublesCount = 0;
    }

    let movementReplays: ReturnType<typeof createMovementReplay>[] | undefined;

    if (card.action.type === 'move' || card.action.type === 'jail') {
        let spaces: number;
        if (isDiagonal) {
            spaces = 0;
        } else if (
            card.action.type === 'move' &&
            (card.action.targetSpace !== undefined || card.action.moveToNearest !== undefined)
        ) {
            spaces = calculateSpacesBetween(currentPos, newPosition);
            if (spaces < 0) {
                throw new Error('Invalid position calculation');
            }
        } else if (
            card.action.type === 'move' &&
            card.action.value !== undefined &&
            card.action.moveToNearest === undefined
        ) {
            spaces = card.action.value;
        } else {
            spaces = calculateSpacesBetween(currentPos, newPosition);
            if (spaces < 0) {
                throw new Error('Invalid position calculation');
            }
        }

        const movementReplay = createMovementReplay(
            gs.gameId,
            playerSlot,
            currentPos,
            newPosition,
            spaces,
            isDiagonal
        );
        movementReplays = [movementReplay];
        addReplayToState(gs, movementReplays);
    }

    if (card.action.type === 'jail') {
        const player = requirePlayer(gs, playerSlot);
        playerEvents.push(
            createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'jail-action',
                `${formatPlayerNameForLog(player.name, playerSlot)} was sent to Interstellar Prison (Go to Interstellar Prison card)`
            )
        );
    }

    return {
        presentation: {
            movementReplays,
            playerEvents: playerEvents.length > 0 ? playerEvents : undefined,
            landingAction,
            passedHyperwarp
        },
        extra: { result }
    };
}

function applyBuild(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    buildAction: 'buildColony' | 'buildCity' | 'sellBuilding'
): ApplyGalactopolyResult {
    let result;
    if (buildAction === 'buildColony') {
        result = BuildingManager.buildColony(gs, playerSlot, propertyId);
    } else if (buildAction === 'buildCity') {
        result = BuildingManager.buildCity(gs, playerSlot, propertyId);
    } else if (buildAction === 'sellBuilding') {
        result = BuildingManager.sellBuilding(gs, playerSlot, propertyId);
    } else {
        throw new Error('Invalid action');
    }

    if (!result.success) {
        throw new Error(result.error || 'Build action failed');
    }

    return {
        presentation: emptyPresentation(),
        extra: { cost: result.cost, amount: result.amount || result.cost }
    };
}

function applyMortgage(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    mortgageAction: 'mortgage' | 'unmortgage'
): ApplyGalactopolyResult {
    const result =
        mortgageAction === 'mortgage'
            ? PropertyManager.mortgageProperty(gs, playerSlot, propertyId)
            : PropertyManager.unmortgageProperty(gs, playerSlot, propertyId);

    if (!result.success) {
        throw new Error(result.error || 'Mortgage action failed');
    }

    if (gs.getPlayerCredits(playerSlot) >= 0) {
        gs.clearNegativeCreditsTimer(playerSlot);
    }

    return {
        presentation: emptyPresentation(),
        extra: {
            amount: 'amount' in result ? result.amount : 'cost' in result ? result.cost : undefined
        }
    };
}

function applySellProperty(gs: GalactopolyGameState, playerSlot: number, propertyId: number): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);

    const result = PropertyManager.sellPropertyToBank(gs, playerSlot, propertyId);
    if (!result.success) {
        throw new Error(result.error || 'Failed to sell property');
    }

    if (gs.getPlayerCredits(playerSlot) >= 0) {
        gs.clearNegativeCreditsTimer(playerSlot);
    }

    return {
        presentation: emptyPresentation(),
        extra: { amount: result.amount }
    };
}

function applyBankrupt(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    requireNotEliminated(gs, playerSlot);
    const player = requirePlayer(gs, playerSlot);

    gs.clearNegativeCreditsTimer(playerSlot);
    TurnManager.eliminatePlayer(gs, playerSlot);
    gs.state.playerCredits[playerSlot] = 0;

    const playerEvents = [
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'bankrupt',
            `${formatPlayerNameForLog(player.name, playerSlot)} went bankrupt and was eliminated.`
        )
    ];

    return {
        presentation: { playerEvents }
    };
}

function applyTradeOffer(
    gs: GalactopolyGameState,
    playerSlot: number,
    recipientSlot: number,
    initiatorProperties: number[],
    recipientProperties: number[],
    initiatorMoney: number,
    recipientMoney: number
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);

    const result = TradeManager.createTradeOffer(
        gs,
        playerSlot,
        recipientSlot,
        initiatorProperties,
        recipientProperties,
        initiatorMoney,
        recipientMoney
    );

    if (!result.success || !result.tradeOffer) {
        throw new Error(result.error || 'Failed to create trade offer');
    }

    const initiator = requirePlayer(gs, playerSlot);
    const recipient = requirePlayer(gs, recipientSlot);

    const message = formatTradeMessage(
        initiator.name,
        playerSlot,
        recipient.name,
        recipientSlot,
        initiatorProperties,
        recipientProperties,
        initiatorMoney,
        recipientMoney
    );

    const playerEvents = [
        createPlayerEvent(playerSlot, initiator.name, initiator.token, 'trade-offer', message)
    ];

    return {
        presentation: { playerEvents, tradeOffer: result.tradeOffer },
        extra: { tradeOffer: result.tradeOffer }
    };
}

function applyTradeAccept(gs: GalactopolyGameState, playerSlot: number, tradeId: string): ApplyGalactopolyResult {
    const trade = gs.getPendingTrades().find(t => t.id === tradeId);
    if (!trade) {
        return { presentation: emptyPresentation() };
    }

    const result = TradeManager.acceptTrade(gs, tradeId, playerSlot);
    if (!result.success) {
        throw new Error(result.error || 'Failed to accept trade');
    }

    const initiator = gs.getPlayerBySlot(trade.initiatorSlot);
    const recipient = gs.getPlayerBySlot(trade.recipientSlot);
    const playerEvents: PlayerEventPayload[] = [];

    if (initiator && recipient) {
        const acceptingPlayer = playerSlot === trade.initiatorSlot ? initiator : recipient;
        const otherPlayer = playerSlot === trade.initiatorSlot ? recipient : initiator;
        const message = `${formatPlayerNameForLog(acceptingPlayer.name, playerSlot)} accepts the trade with ${formatPlayerNameForLog(otherPlayer.name, otherPlayer.slotIndex)}`;
        playerEvents.push(
            createPlayerEvent(playerSlot, acceptingPlayer.name, acceptingPlayer.token, 'trade-accept', message)
        );
    }

    return {
        presentation: { playerEvents: playerEvents.length > 0 ? playerEvents : undefined }
    };
}

function applyTradeReject(gs: GalactopolyGameState, playerSlot: number, tradeId: string): ApplyGalactopolyResult {
    const trade = gs.getPendingTrades().find(t => t.id === tradeId);
    if (!trade) {
        return { presentation: emptyPresentation() };
    }

    const result = TradeManager.rejectTrade(gs, tradeId, playerSlot);
    if (!result.success) {
        throw new Error(result.error || 'Failed to reject trade');
    }

    const playerEvents: PlayerEventPayload[] = [];
    if (trade) {
        const rejectingPlayer = requirePlayer(gs, playerSlot);
        const otherPlayerSlot = trade.initiatorSlot === playerSlot ? trade.recipientSlot : trade.initiatorSlot;
        const otherPlayer = requirePlayer(gs, otherPlayerSlot);
        const message = `${formatPlayerNameForLog(rejectingPlayer.name, playerSlot)} rejects the trade offer from ${formatPlayerNameForLog(otherPlayer.name, otherPlayerSlot)}`;
        playerEvents.push(
            createPlayerEvent(playerSlot, rejectingPlayer.name, rejectingPlayer.token, 'trade-reject', message)
        );
    }

    return {
        presentation: { playerEvents: playerEvents.length > 0 ? playerEvents : undefined }
    };
}

function applyTradeNegotiate(
    gs: GalactopolyGameState,
    playerSlot: number,
    tradeId: string,
    newInitiatorProperties: number[],
    newRecipientProperties: number[],
    newInitiatorMoney: number,
    newRecipientMoney: number
): ApplyGalactopolyResult {
    const result = TradeManager.negotiateTrade(
        gs,
        tradeId,
        playerSlot,
        newInitiatorProperties,
        newRecipientProperties,
        newInitiatorMoney,
        newRecipientMoney
    );

    if (!result.success) {
        throw new Error(result.error || 'Failed to negotiate trade');
    }

    const playerEvents: PlayerEventPayload[] = [];
    if (result.tradeOffer) {
        const initiator = gs.getPlayerBySlot(result.tradeOffer.initiatorSlot);
        const recipient = gs.getPlayerBySlot(result.tradeOffer.recipientSlot);

        if (initiator && recipient) {
            const initiatorProps =
                result.tradeOffer.initiatorProperties.map(getPropertyName).join(', ') || 'nothing';
            const recipientProps =
                result.tradeOffer.recipientProperties.map(getPropertyName).join(', ') || 'nothing';
            const initiatorMoneyStr =
                result.tradeOffer.initiatorMoney > 0 ? formatCredits(result.tradeOffer.initiatorMoney) : '';
            const recipientMoneyStr =
                result.tradeOffer.recipientMoney > 0 ? formatCredits(result.tradeOffer.recipientMoney) : '';

            const message = `${formatPlayerNameForLog(initiator.name, initiator.slotIndex)} negotiates: ${initiatorProps}${result.tradeOffer.initiatorMoney > 0 ? ` and ${initiatorMoneyStr}` : ''} for ${formatPlayerNameForLog(recipient.name, recipient.slotIndex)}'s ${recipientProps}${result.tradeOffer.recipientMoney > 0 ? ` and ${recipientMoneyStr}` : ''}`;

            playerEvents.push(
                createPlayerEvent(playerSlot, initiator.name, initiator.token, 'trade-negotiate', message)
            );
        }
    }

    return {
        presentation: {
            playerEvents: playerEvents.length > 0 ? playerEvents : undefined,
            tradeOffer: result.tradeOffer
        },
        extra: { tradeOffer: result.tradeOffer }
    };
}

function applyAuctionBid(gs: GalactopolyGameState, playerSlot: number, amount: number): ApplyGalactopolyResult {
    if (!gs.state.activeAuction) {
        throw new Error('No active auction');
    }

    const bidResult = AuctionManager.placeBid(gs, playerSlot, amount);
    if (!bidResult.success) {
        throw new Error(bidResult.error || 'Failed to place bid');
    }

    const player = requirePlayer(gs, playerSlot);
    const auction = gs.state.activeAuction!;
    const propertyName = getPropertyName(auction.propertyId);
    const playerEvents: PlayerEventPayload[] = [
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'auction-bid',
            `${formatPlayerNameForLog(player.name, playerSlot)} bids <strong>${amount} credits</strong> on ${formatPropertyNameForLog(propertyName, auction.propertyId)}`
        )
    ];

    processAiAuctionBids(gs, playerEvents);

    return {
        presentation: { playerEvents },
        extra: { auction: gs.state.activeAuction }
    };
}

function applyAuctionPass(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    if (!gs.state.activeAuction) {
        throw new Error('No active auction');
    }

    const passResult = AuctionManager.passOnAuction(gs, playerSlot);
    if (!passResult.success) {
        throw new Error(passResult.error || 'Failed to pass on auction');
    }

    const player = requirePlayer(gs, playerSlot);
    const passEvent = createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'auction-pass',
        `${formatPlayerNameForLog(player.name, playerSlot)} passes on the auction`
    );
    const playerEvents: PlayerEventPayload[] = [passEvent];

    let shouldEndAuction = AuctionManager.checkOnlyOnePlayerRemaining(gs);
    if (!shouldEndAuction) {
        shouldEndAuction = AuctionManager.checkAuctionExpired(gs);
    }

    if (shouldEndAuction) {
        const endResult = AuctionManager.endAuction(gs);
        if (!endResult.success) {
            throw new Error(endResult.error || 'Failed to end auction');
        }

        if (endResult.winnerSlot !== undefined) {
            const winner = requirePlayer(gs, endResult.winnerSlot);
            playerEvents.push(
                createPlayerEvent(
                    endResult.winnerSlot,
                    winner.name,
                    winner.token,
                    'auction-end',
                    `${formatPlayerNameForLog(winner.name, endResult.winnerSlot)} wins the auction for <strong>${endResult.winningBid || 0} credits</strong>`
                )
            );
        }

        return {
            presentation: { playerEvents },
            extra: {
                auctionEnded: true,
                winner: endResult.winnerSlot,
                winningBid: endResult.winningBid
            }
        };
    }

    return {
        presentation: { playerEvents }
    };
}

function applyAuctionEnd(gs: GalactopolyGameState): ApplyGalactopolyResult {
    if (!gs.state.activeAuction) {
        return { presentation: emptyPresentation() };
    }

    if (!AuctionManager.checkAuctionExpired(gs)) {
        throw new Error('Auction has not expired yet');
    }

    const endResult = AuctionManager.endAuction(gs);
    if (!endResult.success) {
        throw new Error(endResult.error || 'Failed to end auction');
    }

    const playerEvents: PlayerEventPayload[] = [];
    if (endResult.winnerSlot !== undefined) {
        const winner = requirePlayer(gs, endResult.winnerSlot);
        const winningBid = endResult.winningBid ?? 0;
        playerEvents.push(
            createPlayerEvent(
                endResult.winnerSlot,
                winner.name,
                winner.token,
                'auction-end',
                `${formatPlayerNameForLog(winner.name, endResult.winnerSlot)} wins the auction for <strong>${winningBid} credits</strong>`
            )
        );
    }

    return {
        presentation: { playerEvents: playerEvents.length > 0 ? playerEvents : undefined },
        extra: {
            auctionEnded: true,
            winner: endResult.winnerSlot,
            winningBid: endResult.winningBid
        }
    };
}

function applyPlayerDisconnected(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    if (gs.state.status !== 'ACTIVE') {
        return { presentation: emptyPresentation() };
    }

    const player = gs.getPlayerBySlot(playerSlot);
    if (!player || player.isAI) {
        return { presentation: emptyPresentation() };
    }

    const disconnectedSlots = gs.state.disconnectedPlayerSlots || [];
    if (disconnectedSlots.includes(playerSlot)) {
        return { presentation: emptyPresentation() };
    }

    gs.state.disconnectedPlayerSlots = [...disconnectedSlots, playerSlot];

    if (gs.currentPlayerSlot === playerSlot) {
        TurnManager.advanceTurn(gs);
    }
    TurnManager.checkAndEndGameIfNeeded(gs);

    return { presentation: emptyPresentation() };
}

/**
 * Apply one game action. Mutates `gs` in place.
 */
export function applyGalactopolyAction(gs: GalactopolyGameState, action: GalactopolyAction): ApplyGalactopolyResult {
    switch (action.type) {
        case 'roll':
            return applyRoll(gs, action.playerSlot);
        case 'endTurn':
            return applyEndTurn(gs, action.playerSlot);
        case 'buyProperty':
            return applyBuyProperty(gs, action.playerSlot, action.propertyId);
        case 'declineProperty':
            return applyDeclineProperty(gs, action.playerSlot, action.propertyId);
        case 'payRent':
            return applyPayRent(gs, action.playerSlot, action.propertyId, action.diceRoll);
        case 'drawCard':
            return applyDrawCard(gs, action.playerSlot, action.cardType);
        case 'executeCardAction':
            return applyExecuteCardAction(gs, action.playerSlot, action.card);
        case 'jailAction':
            return applyJailAction(gs, action.playerSlot, action.action);
        case 'build':
            return applyBuild(gs, action.playerSlot, action.propertyId, action.action);
        case 'mortgage':
            return applyMortgage(gs, action.playerSlot, action.propertyId, action.action);
        case 'sellProperty':
            return applySellProperty(gs, action.playerSlot, action.propertyId);
        case 'bankrupt':
            return applyBankrupt(gs, action.playerSlot);
        case 'tradeOffer':
            return applyTradeOffer(
                gs,
                action.playerSlot,
                action.recipientSlot,
                action.initiatorProperties,
                action.recipientProperties,
                action.initiatorMoney,
                action.recipientMoney
            );
        case 'tradeAccept':
            return applyTradeAccept(gs, action.playerSlot, action.tradeId);
        case 'tradeReject':
            return applyTradeReject(gs, action.playerSlot, action.tradeId);
        case 'tradeNegotiate':
            return applyTradeNegotiate(
                gs,
                action.playerSlot,
                action.tradeId,
                action.newInitiatorProperties,
                action.newRecipientProperties,
                action.newInitiatorMoney,
                action.newRecipientMoney
            );
        case 'auctionBid':
            return applyAuctionBid(gs, action.playerSlot, action.amount);
        case 'auctionPass':
            return applyAuctionPass(gs, action.playerSlot);
        case 'auctionEnd':
            return applyAuctionEnd(gs);
        case 'playerDisconnected':
            return applyPlayerDisconnected(gs, action.playerSlot);
        default: {
            const _exhaustive: never = action;
            throw new Error(`Unknown action type: ${(_exhaustive as GalactopolyAction).type}`);
        }
    }
}
