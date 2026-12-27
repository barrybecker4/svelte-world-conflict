import type { Card, TradeOffer, AuctionState } from '#lib/game/entities/gameTypes.js';
import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';
import type { PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';

/** Wire-safe presentation metadata (not persisted in KV game state). */
export interface GalactopolyActionPresentation {
    movementReplays?: MovementReplay[];
    playerEvents?: PlayerEventPayload[];
    tradeOffer?: TradeOffer;
    landingAction?: LandingAction | null;
    rollResult?: {
        die1: number;
        die2: number;
        total: number;
        isDoubles: boolean;
    };
    passedHyperwarp?: boolean;
}

export type GalactopolyAction =
    | { type: 'roll'; playerSlot: number }
    | { type: 'endTurn'; playerSlot: number }
    | { type: 'buyProperty'; playerSlot: number; propertyId: number }
    | { type: 'declineProperty'; playerSlot: number; propertyId: number }
    | { type: 'payRent'; playerSlot: number; propertyId: number; diceRoll?: number }
    | { type: 'drawCard'; playerSlot: number; cardType: 'random-events' | 'social-admin' }
    | { type: 'executeCardAction'; playerSlot: number; card: Card }
    | { type: 'jailAction'; playerSlot: number; action: 'pay' | 'use-card' | 'roll-doubles' }
    | {
          type: 'build';
          playerSlot: number;
          propertyId: number;
          action: 'buildColony' | 'buildCity' | 'sellBuilding';
      }
    | {
          type: 'mortgage';
          playerSlot: number;
          propertyId: number;
          action: 'mortgage' | 'unmortgage';
      }
    | { type: 'sellProperty'; playerSlot: number; propertyId: number }
    | { type: 'bankrupt'; playerSlot: number }
    | {
          type: 'tradeOffer';
          playerSlot: number;
          recipientSlot: number;
          initiatorProperties: number[];
          recipientProperties: number[];
          initiatorMoney: number;
          recipientMoney: number;
          /** Authoritative server id; required on the wire so clients do not mint a local id. */
          tradeId?: string;
      }
    | { type: 'tradeAccept'; playerSlot: number; tradeId: string }
    | { type: 'tradeReject'; playerSlot: number; tradeId: string }
    | {
          type: 'tradeNegotiate';
          playerSlot: number;
          tradeId: string;
          newInitiatorProperties: number[];
          newRecipientProperties: number[];
          newInitiatorMoney: number;
          newRecipientMoney: number;
          /** Authoritative id for the counter-offer created by negotiate. */
          newTradeId?: string;
      }
    | { type: 'auctionBid'; playerSlot: number; amount: number }
    | { type: 'auctionPass'; playerSlot: number }
    | { type: 'auctionEnd' }
    | { type: 'playerDisconnected'; playerSlot: number }
    | { type: 'playerReconnected'; playerSlot: number };

/** Action as sent on the wire; any variant may carry ephemeral presentation metadata. */
export type GalactopolyWireAction = GalactopolyAction & {
    presentation?: GalactopolyActionPresentation;
};

export interface ApplyGalactopolyResult {
    presentation: GalactopolyActionPresentation;
    extra?: {
        rent?: number;
        cost?: number;
        amount?: number;
        card?: Card;
        result?: unknown;
        auction?: AuctionState;
        tradeOffer?: TradeOffer;
        auctionEnded?: boolean;
        winner?: number;
        winningBid?: number;
        setCompleted?: boolean;
        stillInJail?: boolean;
        isDoubles?: boolean;
    };
}
