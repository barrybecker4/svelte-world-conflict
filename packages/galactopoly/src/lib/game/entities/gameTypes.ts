/**
 * Galactopoly Game Types
 * Core type definitions for the game state and entities
 */

import type { GalactopolyActionPresentation } from '#lib/game/actions/types.js';
import type { PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type BoardSpaceType =
    | 'hyperwarp' // Go
    | 'property' // Planet
    | 'spaceport' // Railroad equivalent
    | 'utility' // Fusion Power or Waste Disposal
    | 'random-events' // Chance
    | 'social-admin' // Community Chest
    | 'interstellar-prison' // Jail
    | 'lottery' // Free Parking
    | 'go-to-prison' // Go to Jail
    | 'wealth-tax' // Wealth Tax
    | 'luxury-tax'; // Luxury Tax

export type PropertyColor = 'brown' | 'light-blue' | 'purple' | 'orange' | 'red' | 'yellow' | 'green' | 'blue';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    difficulty?: 'easy' | 'medium' | 'hard';
    token: TokenType;
    userId?: string;
}

export type TokenType = 'crescent-moon' | 'star-4' | 'star-5' | 'rocket' | 'astronaut' | 'alien';

export interface BoardSpace {
    position: number; // 0-39
    type: BoardSpaceType;
    name: string;
    id?: number; // Only for property/spaceport/utility spaces
}

export interface Property extends BoardSpace {
    id: number; // Required (not optional)
    type: 'property';
    color: PropertyColor;
    price: number;
    baseRent: number;
    rentWithColony: number[]; // Rent with 1, 2, 3, 4 colonies
    rentWithCity: number; // Rent with city
    houseCost: number; // Cost to build colony
    hotelCost: number; // Cost to build city (replaces 4 colonies)
    mortgageValue: number;
    completedSetValue?: number; // Value of completing this set
    twoOfThreeBonus?: number; // Bonus for acquiring 2 of a set where 3rd isn't owned
}

export interface SpacePort extends BoardSpace {
    id: number; // Required (not optional)
    type: 'spaceport';
    price: number;
    rent: number[]; // Rent based on number of spaceports owned
    mortgageValue: number;
    completedSetValue?: number; // Value of completing this set
    twoOfThreeBonus?: number; // Bonus for acquiring 2 of a set where 3rd isn't owned
}

export interface Utility extends BoardSpace {
    id: number; // Required (not optional)
    type: 'utility';
    price: number;
    mortgageValue: number;
    completedSetValue?: number; // Value of completing this set
    twoOfThreeBonus?: number; // Bonus for acquiring 2 of a set where 3rd isn't owned
}

export interface Card {
    id: number;
    type: 'random-events' | 'social-admin';
    title: string;
    description: string;
    action: CardAction;
}

export interface CardAction {
    type: 'move' | 'money' | 'jail' | 'get-out-of-jail' | 'repairs' | 'lottery';
    value?: number; // For move spaces, money amount, etc.
    targetSpace?: number; // For move actions
    moveToNearest?: 'utility' | 'spaceport'; // Resolved at execution from current position
    perHouse?: number; // For repairs
    perHotel?: number; // For repairs
    payEachPlayer?: boolean; // If true, pay value to each other player (current player pays N * value)
    collectFromEachPlayer?: boolean; // If true, collect value from each other player (current player collects N * value)
}

export interface GameSettings {
    planetsCostMultiple: number; // 0.5 to 3.0
    fixedLotteryPayout: number; // 100-1000
    lotteryIncludesFees: boolean;
    hyperwarpPassingAmount: number; // 100-300
    randomPropertyDistribution?: boolean; // If true, randomly distribute all properties evenly among players at game start
    randomTurnOrder?: boolean; // If true, randomly select the first player. If false, first player follows slot order.
}

export interface PlayerSlot {
    slotIndex: number;
    type: 'Set' | 'Open' | 'AI' | 'Disabled';
    name?: string;
    defaultName?: string;
    customName?: string;
    difficulty?: 'easy' | 'medium' | 'hard';
}

export interface PendingGameConfiguration {
    playerSlots: PlayerSlot[];
    settings?: GameSettings;
}

export interface PendingGameData {
    gameId: string;
    roomCode?: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    creator?: string;
    playerCount?: number;
    maxPlayers?: number;
    createdAt?: number;
    gameType?: string;
    players: Array<{ slotIndex: number; name: string }>;
    pendingConfiguration?: PendingGameConfiguration;
    rematchArrivedSlots?: number[];
    rematchGameId?: string;
}

export interface Building {
    propertyId: number;
    type: 'colony' | 'city';
    count: number; // Number of colonies (0-4), or 1 if city
}

export interface JailStatus {
    turns: number; // Number of turns in jail
    canPay: boolean; // Whether player can pay to get out
}

export interface GalactopolyGameStateData {
    gameId: string;
    status: GameStatus;
    /** Optional sim phase; rematch treats `finished` like COMPLETED. */
    phase?: string;
    players: Player[];
    currentPlayerSlot: number;
    turnNumber: number;

    // Board state
    board: BoardSpace[];
    properties: Property[];
    playerPositions: Record<number, number>; // slotIndex -> board position (0-39)

    // Player finances
    playerCredits: Record<number, number>; // slotIndex -> credits
    playerProperties: Record<number, number[]>; // slotIndex -> property IDs
    mortgagedProperties: Set<number>; // Property IDs that are mortgaged

    // Buildings
    buildings: Record<number, Building[]>; // slotIndex -> buildings

    // Cards
    chanceCards: Card[];
    socialAdminCards: Card[];
    chanceDeckIndex: number;
    socialAdminDeckIndex: number;

    // Jail
    playersInJail: Record<number, JailStatus>; // slotIndex -> jail status
    getOutOfJailCards: Record<number, number>; // slotIndex -> count

    // Special spaces
    lotteryPool: number;

    // Game settings
    settings: GameSettings;

    // Turn order: sequence of slot indices defining the turn order for the entire game
    // If not set, turns follow slot order
    turnOrder?: number[]; // slotIndex[]

    // Turn state
    lastDiceRoll?: { die1: number; die2: number; total: number; isDoubles: boolean };
    hasRolled: boolean;
    doublesCount: number; // Consecutive doubles (3 = go to jail)
    canBuild: boolean; // Whether player can build this turn

    // Game end
    endResult?: Player | 'DRAWN_GAME' | null;
    eliminatedPlayers: number[]; // slotIndex[]
    disconnectedPlayerSlots?: number[]; // slotIndex[] - human players who left (token removed from board)

    // RNG state for deterministic gameplay
    rngSeed?: string;
    rngState?: any;

    // Timestamps
    createdAt: number;
    lastUpdateTime: number;

    // Movement replays for animation synchronization (stripped on persist; wire presentation only)
    recentMovementReplays: MovementReplay[];

    /**
     * Capped player event log (newest first). Persisted so reload can restore the UI log.
     * Distinct from wire-only presentation.playerEvents on individual actions.
     */
    playerEventHistory?: PlayerEventPayload[];

    /** Monotonic action log sequence for action-sync */
    actionSeq?: number;

    // Negative credits timer (for auto-bankruptcy)
    negativeCreditsTimer?: Record<number, number>; // slotIndex -> timestamp when credits went negative

    // Trading
    pendingTrades?: TradeOffer[]; // Active trade offers
    rejectedTradeOfferSignatures?: string[]; // Signatures of recently rejected offers so AI does not re-propose (capped)

    // Auctions
    activeAuction?: AuctionState; // Current auction data

    /**
     * Outstanding Buy / Decline decision after landing on an unowned property.
     * Cleared when the player buys or declines (auction starts). Persisted so reload
     * can restore the prompt and so end-turn/roll stay blocked until resolved.
     */
    pendingPurchase?: { propertyId: number; playerSlot: number };
}

export interface MovementReplay {
    id: string;
    playerSlotIndex: number;
    fromPosition: number;
    toPosition: number;
    spaces: number;
    diceRoll?: { die1: number; die2: number; total: number };
    isDiagonal: boolean; // Whether it's a diagonal move (go to prison)
    timestamp: number;
    /** Has this replay been played on the client? */
    played?: boolean;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    players: Player[];
    gameState?: GalactopolyGameStateData;
    createdAt: number;
    lastUpdateAt: number;
    gameType?: 'MULTIPLAYER' | 'AI';
    pendingConfiguration?: PendingGameConfiguration;
    /**
     * AI-first opening turns finish before the board mounts. Persisted so GET /game
     * can return presentation even if the create/start HTTP stash was missed.
     */
    openingPresentation?: GalactopolyActionPresentation;
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
}

export type PlayerEventType =
    | 'buy-property'
    | 'decline-property'
    | 'land-on'
    | 'pay-rent'
    | 'roll-dice'
    | 'roll-doubles'
    | 'hyperwarp-pass'
    | 'money'
    | 'pay-tax'
    | 'draw-card'
    | 'jail-action'
    | 'lottery'
    | 'complete-set'
    | 'trade-offer'
    | 'trade-accept'
    | 'trade-reject'
    | 'trade-negotiate'
    | 'auction-start'
    | 'auction-bid'
    | 'auction-pass'
    | 'auction-end'
    | 'bankrupt';

export interface TradeOffer {
    id: string; // Unique trade offer ID (authoritative on server; clients must reuse wire id)
    initiatorSlot: number; // Player who initiated the trade
    recipientSlot: number; // Player receiving the trade offer
    initiatorProperties: number[]; // Property IDs from initiator
    recipientProperties: number[]; // Property IDs from recipient
    initiatorMoney: number; // Credits from initiator
    recipientMoney: number; // Credits from recipient
    status: 'pending' | 'negotiated'; // Status of the trade
    createdAt: number; // Timestamp when trade was created
    lastUpdated: number; // Timestamp when trade was last updated
}

export interface AuctionBid {
    playerSlot: number;
    amount: number;
    timestamp: number;
}

export interface AuctionState {
    propertyId: number;
    propertyName: string;
    currentBid: number; // Starts at 1
    highestBidderSlot: number | null;
    startTime: number; // Timestamp when auction started
    lastBidTime: number | null; // Timestamp of last bid
    bids: AuctionBid[]; // Bid history
    originalLanderSlot: number; // Player who declined to buy (gets property if no bids)
    passedPlayers: number[]; // Player slots who have passed on the auction
}
