// Reactive game state store

import { writable, derived, get, type Writable } from 'svelte/store';
import type { GameState, Company, MacroState, GameStateData } from '#lib/game/types.js';
import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import { dedupeEventLogByIdAndTechUnlockMilestone } from '#lib/game/utils/eventLogUtils.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
import { mergePendingPolicyVotesFromCurrent, clearLocalPolicyVoteAcksForGame } from './mergePendingPolicyVotes';
import { mergeEventLogsForUpdate } from './mergeEventLogsForUpdate';

/** Relation of incoming snapshot to current store state for ordering (tickCount, then calendar date). */
export type SimulationCursorRelation = 'ahead' | 'same' | 'behind';

function getGameCurrentDateMs(state: GameState): number | null {
    const d = state.currentDate;
    if (d == null) return null;
    try {
        return deserializeDate(d as Date | string).getTime();
    } catch {
        return null;
    }
}

/**
 * Compare incoming snapshot to current store state. Used to accept payloads whose `lastUpdateAt`
 * lags storage (e.g. throttled save) while simulation still advanced.
 */
export function compareSimulationCursor(current: GameState, incoming: GameState): SimulationCursorRelation {
    const inTick = incoming.tickCount ?? 0;
    const curTick = current.tickCount ?? 0;
    if (inTick > curTick) return 'ahead';
    if (inTick < curTick) return 'behind';
    const inMs = getGameCurrentDateMs(incoming);
    const curMs = getGameCurrentDateMs(current);
    if (inMs != null && curMs != null) {
        if (inMs > curMs) return 'ahead';
        if (inMs < curMs) return 'behind';
    }
    return 'same';
}

// Main game state store
export const gameState: Writable<GameState | null> = writable(null);

// Store for playerId to determine which company to show (must be store so companyAndMacro can depend on it)
const currentPlayerIdStore: Writable<string | null> = writable(null);

/**
 * Company and macro from the same game state snapshot. Use this when both are needed
 * so they never flip (e.g. allocation page projected workforce under bitcoin standard).
 */
export const companyAndMacro = derived([gameState, currentPlayerIdStore], ([state, playerId]) => {
    if (!state) return { company: null as Company | null, macro: null as MacroState | null };
    const company = playerId
        ? (Array.from(state.companies.values()).find(c => c.founderId === playerId) ?? null)
        : null;
    const resolved = company ?? Array.from(state.companies.values())[0] ?? null;
    return { company: resolved, macro: state.macro };
});

// Helper stores for easy access to nested state (updated in sync for other consumers)
export const currentCompany: Writable<Company | null> = writable(null);
export const macroState: Writable<MacroState | null> = writable(null);

// Track which game the store holds so we don't merge state from a different game
let currentGameId: string | null = null;

/** Highest applied `GameRecord.lastUpdateAt` per game (WebSocket / tick / action payloads). */
const lastAppliedLastUpdateAtByGameId = new Map<string, number>();

export function getCurrentGameId(): string | null {
    return currentGameId;
}

export interface UpdateGameStateMeta {
    /**
     * When set with `gameId`, used with `tickCount` / `currentDate` to ignore stale snapshots.
     * Lower `lastUpdateAt` still applies if the simulation cursor is strictly ahead of the store.
     */
    lastUpdateAt?: number;
    /** Skip ordering guard — use for authoritative `policy_vote` HTTP responses (can race with higher lastUpdateAt ticks). */
    forceApply?: boolean;
}

/**
 * Clear game state (e.g. when leaving a game). Resets currentGameId so the next
 * load is not treated as the same game.
 */
export function clearGameState(): void {
    if (currentGameId) {
        clearLocalPolicyVoteAcksForGame(currentGameId);
    }
    currentGameId = null;
    lastAppliedLastUpdateAtByGameId.clear();
    currentPlayerIdStore.set(null);
    gameState.set(null);
    currentCompany.set(null);
    macroState.set(null);
}

/**
 * Set the current player ID (used to determine which company to show)
 */
export function setCurrentPlayerId(playerId: string | null): void {
    currentPlayerIdStore.set(playerId);
    // Update currentCompany if gameState is already loaded
    const state = get(gameState);
    if (state) {
        updateCurrentCompany(state);
    }
}

/**
 * Initialize game state store (full replace). Use when loading a game page or when
 * switching to a different game so history/log are not merged from the previous game.
 */
export function initializeGameState(
    state: GameStateData | GameState,
    playerId?: string | null,
    gameId?: string | null
): void {
    if (playerId !== undefined) {
        currentPlayerIdStore.set(playerId);
    }
    if (gameId !== undefined) {
        const prevId = currentGameId;
        currentGameId = gameId;
        if (prevId && gameId && prevId !== gameId) {
            clearLocalPolicyVoteAcksForGame(prevId);
        }
        if (gameId) lastAppliedLastUpdateAtByGameId.delete(gameId);
    }
    const deserialized = deserializeGameState(state);
    if (deserialized.eventLog?.length) {
        deserialized.eventLog = dedupeEventLogByIdAndTechUnlockMilestone(deserialized.eventLog);
    }
    gameState.set(deserialized);
    updateDerivedStores(deserialized);
}

/**
 * Update game state (called when simulation ticks or WebSocket updates).
 * Preserves the fuller macro history when the incoming update has fewer entries (e.g. WebSocket
 * broadcast trims to ~7), but merges the incoming tail so event-driven price moves (e.g. black
 * swan stock drops) from the broadcast are visible on charts instead of being overwritten by
 * stale API-fetched data.
 * Similarly preserves the fuller event log when incoming has fewer (WebSocket broadcasts
 * only last 30 entries). Prevents Events page from flipping between long and short lists.
 * When gameId is provided and differs from the store's current game, we do a full replace
 * (no merge) so the previous game's history does not appear on the new game's charts.
 */
export function updateGameState(
    state: GameState | GameStateData,
    playerId?: string | null,
    gameId?: string | null,
    meta?: UpdateGameStateMeta
): void {
    if (playerId !== undefined) {
        currentPlayerIdStore.set(playerId);
    }
    const deserialized = deserializeGameState(state);
    const current = get(gameState);
    const isDifferentGame = gameId != null && gameId !== currentGameId;
    const effectivePlayerId = playerId !== undefined ? playerId : get(currentPlayerIdStore);
    if (isDifferentGame) {
        if (currentGameId) {
            clearLocalPolicyVoteAcksForGame(currentGameId);
        }
        currentGameId = gameId;
    }
    if (!isDifferentGame && meta?.lastUpdateAt != null && gameId != null && current != null && !meta?.forceApply) {
        const cursor = compareSimulationCursor(current, deserialized);
        if (cursor === 'behind') {
            return;
        }
        const prev = lastAppliedLastUpdateAtByGameId.get(gameId) ?? 0;
        // Reject only strictly older snapshots (stale storage / race). Same `lastUpdateAt` as
        // `prev` is allowed: duplicate tick/WS payloads with the same version are idempotent
        // and must not block applying a later tick that still shares the same persisted version
        // (e.g. save throttle) while the simulation cursor is unchanged.
        if (meta.lastUpdateAt < prev) {
            if (cursor !== 'ahead') {
                return;
            }
        }
    }
    if (!isDifferentGame && current?.macroHistory && deserialized.macroHistory) {
        const incoming = deserialized.macroHistory;
        const curr = current.macroHistory;
        if (curr.length > incoming.length && incoming.length > 0) {
            const incomingLast = deserializeDate(incoming[incoming.length - 1].date as Date | string);
            const currLast = deserializeDate(curr[curr.length - 1].date as Date | string);
            if (incomingLast >= currLast) {
                deserialized.macroHistory = curr.slice(0, -incoming.length).concat(incoming);
            } else {
                deserialized.macroHistory = curr;
            }
        }
    }
    if (!isDifferentGame && current?.eventLog && deserialized.eventLog) {
        deserialized.eventLog = mergeEventLogsForUpdate(current.eventLog, deserialized.eventLog);
    }
    if (deserialized.eventLog?.length) {
        deserialized.eventLog = dedupeEventLogByIdAndTechUnlockMilestone(deserialized.eventLog);
    }
    if (
        !isDifferentGame &&
        current?.macro?.monetaryStandard === 'bitcoin' &&
        deserialized.macro?.monetaryStandard !== 'bitcoin'
    ) {
        deserialized.macro.monetaryStandard = 'bitcoin';
    }
    if (!isDifferentGame && current) {
        mergePendingPolicyVotesFromCurrent(current, deserialized, effectivePlayerId, gameId);
    }
    gameState.set(deserialized);
    updateDerivedStores(deserialized);
    if (!isDifferentGame && meta?.lastUpdateAt != null && gameId != null) {
        const prev = lastAppliedLastUpdateAtByGameId.get(gameId) ?? 0;
        lastAppliedLastUpdateAtByGameId.set(gameId, Math.max(prev, meta.lastUpdateAt));
    }
}

/**
 * Update current company based on playerId
 */
function updateCurrentCompany(state: GameState): void {
    const playerId = get(currentPlayerIdStore);
    if (playerId) {
        // Find player's company by founderId
        const playerCompany = Array.from(state.companies.values()).find(c => c.founderId === playerId);
        if (playerCompany) {
            currentCompany.set(playerCompany);
            return;
        }
    }
    // Fallback to first company if no playerId or player's company not found
    const firstCompany = Array.from(state.companies.values())[0] ?? null;
    currentCompany.set(firstCompany);
}

/**
 * Update derived stores from main game state
 */
function updateDerivedStores(state: GameState): void {
    updateCurrentCompany(state);
    macroState.set(state.macro);
}

/**
 * Get company by ID
 */
export function getCompany(state: GameState, companyId: string): Company | null {
    return state.companies.get(companyId) || null;
}

/**
 * Get current date as formatted string
 * Handles both Date objects and date strings (for defensive programming)
 */
export function formatGameDate(date: Date | string): string {
    const dateObj = date instanceof Date ? date : new Date(date);
    if (isNaN(dateObj.getTime())) {
        return 'Invalid Date';
    }
    return dateObj.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}
