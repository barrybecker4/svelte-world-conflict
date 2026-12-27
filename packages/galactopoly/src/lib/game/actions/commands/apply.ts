import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import type { DiceRoll } from '#lib/game/mechanics/DiceRoller.js';
import type { ApplyGalactopolyResult, GalactopolyAction, GalactopolyActionPresentation } from '../types';
import { applyAuctionBid, applyAuctionEnd, applyAuctionPass } from './auction';
import { applyDrawCard, applyExecuteCardAction } from './card';
import { applyJailAction } from './jail';
import {
    applyBuyProperty,
    applyBuild,
    applyDeclineProperty,
    applyMortgage,
    applyPayRent,
    applySellProperty
} from './property';
import { applyRoll } from './roll';
import { applyTradeAccept, applyTradeNegotiate, applyTradeOffer, applyTradeReject } from './trade';
import { applyBankrupt, applyEndTurn, applyPlayerDisconnected, applyPlayerReconnected } from './turn';

export interface ApplyGalactopolyOptions {
    authoritativeRoll?: DiceRoll;
    wirePresentation?: GalactopolyActionPresentation;
}

function applyPropertyAction(gs: GalactopolyGameState, action: GalactopolyAction): ApplyGalactopolyResult | null {
    switch (action.type) {
        case 'buyProperty':
            return applyBuyProperty(gs, action.playerSlot, action.propertyId);
        case 'declineProperty':
            return applyDeclineProperty(gs, action.playerSlot, action.propertyId);
        case 'payRent':
            return applyPayRent(gs, action.playerSlot, action.propertyId, action.diceRoll);
        case 'build':
            return applyBuild(gs, action.playerSlot, action.propertyId, action.action);
        case 'mortgage':
            return applyMortgage(gs, action.playerSlot, action.propertyId, action.action);
        case 'sellProperty':
            return applySellProperty(gs, action.playerSlot, action.propertyId);
        default:
            return null;
    }
}

function applyTradeAction(
    gs: GalactopolyGameState,
    action: GalactopolyAction,
    options?: ApplyGalactopolyOptions
): ApplyGalactopolyResult | null {
    const presentationTradeId = options?.wirePresentation?.tradeOffer?.id;
    switch (action.type) {
        case 'tradeOffer':
            return applyTradeOffer(
                gs,
                action.playerSlot,
                action.recipientSlot,
                action.initiatorProperties,
                action.recipientProperties,
                action.initiatorMoney,
                action.recipientMoney,
                action.tradeId ?? presentationTradeId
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
                action.newRecipientMoney,
                action.newTradeId ?? presentationTradeId
            );
        default:
            return null;
    }
}

function applyAuctionAction(gs: GalactopolyGameState, action: GalactopolyAction): ApplyGalactopolyResult | null {
    switch (action.type) {
        case 'auctionBid':
            return applyAuctionBid(gs, action.playerSlot, action.amount);
        case 'auctionPass':
            return applyAuctionPass(gs, action.playerSlot);
        case 'auctionEnd':
            return applyAuctionEnd(gs);
        default:
            return null;
    }
}

function applyPrimaryAction(
    gs: GalactopolyGameState,
    action: GalactopolyAction,
    options?: ApplyGalactopolyOptions
): ApplyGalactopolyResult | null {
    switch (action.type) {
        case 'roll':
            return applyRoll(gs, action.playerSlot, options?.authoritativeRoll);
        case 'endTurn':
            return applyEndTurn(gs, action.playerSlot);
        case 'drawCard':
            return applyDrawCard(gs, action.playerSlot, action.cardType);
        case 'executeCardAction':
            return applyExecuteCardAction(gs, action.playerSlot, action.card);
        case 'jailAction':
            return applyJailAction(gs, action.playerSlot, action.action, options?.authoritativeRoll);
        case 'bankrupt':
            return applyBankrupt(gs, action.playerSlot);
        case 'playerDisconnected':
            return applyPlayerDisconnected(gs, action.playerSlot);
        case 'playerReconnected':
            return applyPlayerReconnected(gs, action.playerSlot);
        default:
            return null;
    }
}

export function applyGalactopolyAction(
    gs: GalactopolyGameState,
    action: GalactopolyAction,
    options?: ApplyGalactopolyOptions
): ApplyGalactopolyResult {
    return (
        applyPrimaryAction(gs, action, options) ??
        applyPropertyAction(gs, action) ??
        applyTradeAction(gs, action, options) ??
        applyAuctionAction(gs, action) ??
        (() => {
            throw new Error(`Unknown action type: ${(action as GalactopolyAction).type}`);
        })()
    );
}
