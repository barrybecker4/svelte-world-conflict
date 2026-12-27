import {
    DEFAULT_GAME_DURATION,
    DEFAULT_RATING_FILTER,
    DEFAULT_TIME_LIMIT_MS,
    DEFAULT_TIMERS_ENABLED,
    isGameDuration,
    MIN_PLAYERS,
    resolveRatingFilter
} from './constants';
import { cardsNeededToDeal, dealInitialState, filterDilemmas } from '#lib/core/deal.js';
import { listDilemmasByRatings } from '#lib/core/dilemmaBank.js';
import type { ContentRating, GameDuration, GameRecord } from './types';

export function countNamedPlayers(game: GameRecord): number {
    return game.players.filter(p => p.name.trim()).length;
}

export function isLobbyReadyToStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return game.players.every(p => p.name.trim().length > 0) && countNamedPlayers(game) >= MIN_PLAYERS;
}

export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return countNamedPlayers(game) >= MIN_PLAYERS;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    const named = game.players.filter(p => p.name.trim());
    const n = named.length;
    if (n < MIN_PLAYERS) {
        throw new Error(`Need at least ${MIN_PLAYERS} players`);
    }

    const ratingFilter = resolveRatingFilter(game.ethicsState ?? {});
    const tagFilter = game.ethicsState?.tagFilter ?? [];
    const timersEnabled = game.ethicsState?.timersEnabled ?? DEFAULT_TIMERS_ENABLED;
    const timeLimitMs = game.ethicsState?.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
    const gameDuration = isGameDuration(game.ethicsState?.gameDuration)
        ? game.ethicsState.gameDuration
        : DEFAULT_GAME_DURATION;
    const pool = listDilemmasByRatings(ratingFilter, tagFilter);
    const needed = cardsNeededToDeal(n, gameDuration);
    if (pool.length < needed) {
        throw new Error(
            `Not enough dilemmas for ${n} players with current filters (need ${needed}, have ${pool.length})`
        );
    }

    // Compact players to named seats only for the active match.
    game.players = named.map((p, i) => ({ ...p, slotIndex: i }));
    game.maxPlayers = n;
    game.hostSlotIndex = 0;

    game.ethicsState = dealInitialState(
        game.players,
        pool.map(d => d.id),
        ratingFilter,
        tagFilter,
        now,
        Math.random,
        {
            timersEnabled,
            timeLimitMs,
            gameDuration
        }
    );
    game.ethicsState.judgeMode = n === 2;
    game.status = 'ACTIVE';
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
}

export function createPendingEthicsState(
    ratingFilter: ContentRating[] = DEFAULT_RATING_FILTER,
    tagFilter: string[] = [],
    options: { timersEnabled?: boolean; timeLimitMs?: number; gameDuration?: GameDuration } = {}
) {
    return {
        phase: 'ASK' as const,
        phaseStartedAt: 0,
        phaseEndsAt: 0,
        turnIndex: 0,
        askingSlot: 0,
        hands: {},
        replies: {},
        dilemmaDeck: [],
        dilemmaDiscard: [],
        replyDeck: [],
        replyDiscard: [],
        active: null,
        turnLog: [],
        winnerSlot: null,
        ratingFilter: resolveRatingFilter({ ratingFilter }),
        tagFilter,
        timersEnabled: options.timersEnabled ?? DEFAULT_TIMERS_ENABLED,
        timeLimitMs: options.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS,
        gameDuration: isGameDuration(options.gameDuration) ? options.gameDuration : DEFAULT_GAME_DURATION,
        oneCardAnnounced: [],
        judgeMode: false,
        judgeVerdict: null,
        judgeReason: null,
        endedByLeave: false
    };
}

void filterDilemmas;
