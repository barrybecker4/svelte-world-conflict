import { shuffleInPlace } from 'multiplayer-framework/shared';
import {
    DEFAULT_GAME_DURATION,
    DEFAULT_RATING_FILTER,
    DEFAULT_TIME_LIMIT_MS,
    DEFAULT_TIMERS_ENABLED,
    handSizeFor,
    isGameDuration,
    normalizeRatingFilter,
    REPLIES
} from './constants';
import { durationForPhase } from './phases';
import type { ActiveTurn, EthicsGameState, ContentRating, Dilemma, GameDuration, Player, Reply } from './types';

export function filterDilemmas(all: Dilemma[], ratingFilter: ContentRating[], tagFilter: string[]): Dilemma[] {
    const ratings = normalizeRatingFilter(ratingFilter);
    const tags = tagFilter.map(t => t.toLowerCase());
    return all.filter(d => {
        if (ratings.length > 0 && !ratings.includes(d.rating)) return false;
        if (tags.length === 0) return true;
        return d.tags.some(t => tags.includes(t.toLowerCase()));
    });
}

export function buildReplyDeck(count: number, rng: () => number = Math.random): Reply[] {
    const deck: Reply[] = [];
    for (let i = 0; i < count; i++) {
        deck.push(REPLIES[i % REPLIES.length]!);
    }
    shuffleInPlace(deck, rng);
    return deck;
}

export function drawReply(state: EthicsGameState, rng: () => number = Math.random): Reply {
    if (state.replyDeck.length === 0) {
        state.replyDeck = [...state.replyDiscard];
        state.replyDiscard = [];
        shuffleInPlace(state.replyDeck, rng);
    }
    const card = state.replyDeck.shift();
    if (!card) {
        // Safety: rebuild a fresh mix if both piles somehow empty.
        state.replyDeck = buildReplyDeck(36, rng);
        return state.replyDeck.shift()!;
    }
    return card;
}

export function drawDilemma(state: EthicsGameState, rng: () => number = Math.random): string | null {
    if (state.dilemmaDeck.length === 0) {
        if (state.dilemmaDiscard.length === 0) return null;
        state.dilemmaDeck = [...state.dilemmaDiscard];
        state.dilemmaDiscard = [];
        shuffleInPlace(state.dilemmaDeck, rng);
    }
    return state.dilemmaDeck.shift() ?? null;
}

export function createEmptyActiveTurn(askingSlot: number): ActiveTurn {
    return {
        askingSlot,
        answeringSlot: null,
        dilemmaId: null,
        promptText: null,
        embellishment: null,
        answer: null,
        dependsReason: null,
        replyWas: null,
        matched: null,
        challengerSlot: null,
        askerPassedChallenge: false,
        challengePassedSlots: [],
        challengeReason: null,
        defense: null,
        rebuttal: null,
        votes: {},
        voteReveal: false,
        giveFromSlot: null,
        giveToSlot: null
    };
}

export function dealInitialState(
    players: Player[],
    dilemmaIds: string[],
    ratingFilter: ContentRating[],
    tagFilter: string[],
    now: number,
    rng: () => number = Math.random,
    options: { timersEnabled?: boolean; timeLimitMs?: number; gameDuration?: GameDuration } = {}
): EthicsGameState {
    const named = players.filter(p => p.name.trim());
    const n = named.length;
    const gameDuration = isGameDuration(options.gameDuration) ? options.gameDuration : DEFAULT_GAME_DURATION;
    const handSize = handSizeFor(n, gameDuration);
    const deck = [...dilemmaIds];
    shuffleInPlace(deck, rng);

    const hands: Record<string, string[]> = {};
    for (const p of named) {
        hands[String(p.slotIndex)] = [];
    }
    for (let i = 0; i < handSize; i++) {
        for (const p of named) {
            const id = deck.shift();
            if (id) hands[String(p.slotIndex)]!.push(id);
        }
    }

    const replyDeck = buildReplyDeck(Math.max(36, n * 6), rng);
    const replies: Record<string, Reply> = {};
    for (const p of named) {
        replies[String(p.slotIndex)] = replyDeck.shift()!;
    }

    const firstAsker = named[0]!.slotIndex;
    const timersEnabled = options.timersEnabled ?? DEFAULT_TIMERS_ENABLED;
    const timeLimitMs = options.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
    const askDuration = durationForPhase('ASK', { timersEnabled, timeLimitMs });
    const selectedRatings = normalizeRatingFilter(ratingFilter);

    return {
        phase: 'ASK',
        phaseStartedAt: now,
        phaseEndsAt: askDuration > 0 ? now + askDuration : 0,
        turnIndex: 0,
        askingSlot: firstAsker,
        hands,
        replies,
        dilemmaDeck: deck,
        dilemmaDiscard: [],
        replyDeck,
        replyDiscard: [],
        active: createEmptyActiveTurn(firstAsker),
        turnLog: [],
        winnerSlot: null,
        ratingFilter: selectedRatings.length ? selectedRatings : [...DEFAULT_RATING_FILTER],
        tagFilter,
        timersEnabled,
        timeLimitMs,
        gameDuration,
        oneCardAnnounced: [],
        judgeMode: n === 2,
        judgeVerdict: null,
        judgeReason: null,
        endedByLeave: false
    };
}

export function cardsNeededToDeal(
    playerCount: number,
    gameDuration: GameDuration = DEFAULT_GAME_DURATION
): number {
    return handSizeFor(playerCount, gameDuration) * playerCount;
}
