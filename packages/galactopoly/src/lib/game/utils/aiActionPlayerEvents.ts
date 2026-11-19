import type { PlayerEventType, TokenType } from '#lib/game/entities/gameTypes.js';
import { createPlayerEvent, type PlayerEventPayload } from './playerEventFactory';

export interface AiActionLike {
    type: string;
    message?: string;
}

export function resolveAiActionEventType(action: AiActionLike): PlayerEventType | null {
    if (!action.message) return null;

    switch (action.type) {
        case 'bankrupt':
            return 'bankrupt';
        case 'pay-rent':
            return 'pay-rent';
        case 'pay-tax':
            return 'pay-tax';
        case 'buy-property':
            return 'buy-property';
        case 'decline-property':
            return 'decline-property';
        case 'draw-card':
            return 'draw-card';
        case 'roll-dice':
            return 'roll-dice';
        case 'roll-doubles':
            return 'roll-doubles';
        case 'hyperwarp-pass':
            return 'hyperwarp-pass';
        case 'money':
            return 'money';
        case 'trade-offer':
            return 'trade-offer';
        case 'trade-accept':
            return 'trade-accept';
        case 'trade-reject':
            return 'trade-reject';
        case 'auction-start':
            return 'auction-start';
        case 'auction-bid':
            return 'auction-bid';
        case 'auction-end':
            return 'auction-end';
        case 'land-on':
            return 'land-on';
        case 'none':
            if (/prison|Prison/.test(action.message)) return 'jail-action';
            if (action.message.includes('from the Lottery')) return 'lottery';
            if (action.message.includes('passes Hyperwarp')) return 'hyperwarp-pass';
            if (/\brolls?\s+\d+/i.test(action.message) || /\brolled\s+\d+/i.test(action.message)) return 'roll-dice';
            if (action.message.includes('lands on')) return 'land-on';
            if (/\b(collects|pays)\s+<strong>\d+/i.test(action.message)) return 'money';
            return null;
        default:
            return null;
    }
}

export function aiActionToPlayerEvent(
    playerSlot: number,
    playerName: string,
    playerToken: TokenType,
    action: AiActionLike
): PlayerEventPayload | null {
    const eventType = resolveAiActionEventType(action);
    if (!eventType) return null;

    return createPlayerEvent(playerSlot, playerName, playerToken, eventType, action.message!);
}

export function aiActionsToPlayerEvents(
    playerSlot: number,
    playerName: string,
    playerToken: TokenType,
    actions: AiActionLike[]
): PlayerEventPayload[] {
    const events: PlayerEventPayload[] = [];
    for (const action of actions) {
        const event = aiActionToPlayerEvent(playerSlot, playerName, playerToken, action);
        if (event) events.push(event);
    }
    return events;
}
