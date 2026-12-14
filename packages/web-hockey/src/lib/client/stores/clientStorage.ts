import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import {
    WEB_HOCKEY_CONSTANTS,
    isFrictionOption,
    type FrictionOption,
    type ScoreToOption
} from '#lib/game/constants/gameConstants.js';
import { createClientStorage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';

export interface GameCreatorInfo {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
}

export interface WebHockeyGameConfiguration {
    tableSize: number;
    scoreTo: ScoreToOption;
    puckFriction?: FrictionOption;
    playerSlots?: PlayerSlot[];
}

const CREATOR_KEY = 'wh_creator';
const GAME_CONFIG_KEY = 'wh_game_config';
const LOCAL_CHECKPOINT_KEY = 'wh_local_checkpoint';
const storage = createClientStorage({ prefix: 'wh_' });

type SlotPlayer = { slotIndex: number; name: string; isAI: boolean };

export function loadPlayerName(): string | null {
    return storage.loadPlayerName();
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

/**
 * The seat this tab holds lives in sessionStorage (per tab), not localStorage, so a second
 * tab in the same browser is not treated as the same guest (#482). Same-tab reload still
 * restores the seat because sessionStorage survives reload.
 */
export function saveGameCreator(gameId: string, info: GameCreatorInfo): void {
    try {
        sessionStorage.setItem(CREATOR_KEY, JSON.stringify({ gameId, ...info }));
        // Drop legacy shared-browser seat so other tabs cannot reclaim it.
        localStorage.removeItem(CREATOR_KEY);
    } catch (error) {
        logger.error('Error saving game creator:', error);
    }
}

function parseCreatorRaw(raw: string | null, gameId: string): GameCreatorInfo | null {
    if (!raw) return null;
    try {
        const stored = JSON.parse(raw) as { gameId: string } & GameCreatorInfo;
        if (stored.gameId !== gameId) return null;
        const { gameId: _g, ...data } = stored;
        return data;
    } catch {
        return null;
    }
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    try {
        const fromSession = parseCreatorRaw(sessionStorage.getItem(CREATOR_KEY), gameId);
        if (fromSession) return fromSession;

        // One-time migrate of pre-#482 localStorage seats into this tab only.
        const fromLegacy = parseCreatorRaw(localStorage.getItem(CREATOR_KEY), gameId);
        if (!fromLegacy) return null;
        saveGameCreator(gameId, fromLegacy);
        return fromLegacy;
    } catch {
        return null;
    }
}

function persistLocalSlot(gameId: string, player: SlotPlayer, isCreator: boolean): void {
    saveGameCreator(gameId, {
        playerId: String(player.slotIndex),
        playerSlotIndex: player.slotIndex,
        playerName: player.name,
        isCreator
    });
}

/**
 * Resolve which slot this tab controls. Prefers a valid per-tab creator record, then the
 * sole human in a skirmish. Does not reclaim seats via the shared localStorage display name
 * — that would let a second tab take over the first (#482).
 */
export function resolveLocalSlotIndex(gameId: string, players: SlotPlayer[]): number | null {
    const creator = loadGameCreator(gameId);
    if (creator && players.some(p => p.slotIndex === creator.playerSlotIndex)) {
        return creator.playerSlotIndex;
    }

    const humans = players.filter(p => !p.isAI);
    if (humans.length === 1) {
        const only = humans[0]!;
        persistLocalSlot(gameId, only, false);
        return only.slotIndex;
    }

    return null;
}

/** Browser-sim checkpoint so refresh can resume `playMode: local` matches. */
export function saveLocalGameCheckpoint(gameId: string, state: WebHockeyState): void {
    try {
        sessionStorage.setItem(LOCAL_CHECKPOINT_KEY, JSON.stringify({ gameId, state, savedAt: Date.now() }));
    } catch (error) {
        logger.error('Error saving local game checkpoint:', error);
    }
}

let checkpointIdleHandle: number | null = null;
let pendingCheckpoint: { gameId: string; state: WebHockeyState } | null = null;

/**
 * Coalesce checkpoint writes off the tick/render path (JSON.stringify + sessionStorage
 * on every few ticks can hitch the main thread).
 */
export function scheduleLocalGameCheckpoint(gameId: string, state: WebHockeyState): void {
    pendingCheckpoint = { gameId, state };
    if (checkpointIdleHandle !== null) return;

    const flush = () => {
        checkpointIdleHandle = null;
        const pending = pendingCheckpoint;
        pendingCheckpoint = null;
        if (!pending) return;
        saveLocalGameCheckpoint(pending.gameId, pending.state);
    };

    if (typeof requestIdleCallback === 'function') {
        checkpointIdleHandle = requestIdleCallback(flush, { timeout: 2000 }) as unknown as number;
    } else {
        checkpointIdleHandle = setTimeout(flush, 0) as unknown as number;
    }
}

export function loadLocalGameCheckpoint(gameId: string): WebHockeyState | null {
    try {
        const raw = sessionStorage.getItem(LOCAL_CHECKPOINT_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw) as { gameId: string; state: WebHockeyState };
        if (stored.gameId !== gameId || !stored.state) return null;
        return stored.state;
    } catch {
        return null;
    }
}

export function clearLocalGameCheckpoint(): void {
    try {
        sessionStorage.removeItem(LOCAL_CHECKPOINT_KEY);
    } catch {
        // ignore
    }
}

export function saveGameConfiguration(config: WebHockeyGameConfiguration): void {
    try {
        localStorage.setItem(GAME_CONFIG_KEY, JSON.stringify(config));
    } catch (error) {
        logger.error('Error saving game config:', error);
    }
}

export function loadGameConfiguration(): WebHockeyGameConfiguration | null {
    try {
        const raw = localStorage.getItem(GAME_CONFIG_KEY);
        return raw ? normalizeGameConfiguration(JSON.parse(raw)) : null;
    } catch {
        return null;
    }
}

/**
 * Saved settings may be stale or hand-edited; replace anything that is not a valid option with
 * the default so every setup control shows a selected value that matches what the match uses.
 */
export function normalizeGameConfiguration(raw: unknown): WebHockeyGameConfiguration | null {
    if (!raw || typeof raw !== 'object') return null;
    const saved = raw as Partial<Record<keyof WebHockeyGameConfiguration, unknown>>;
    const { MIN_PLAYERS, MAX_PLAYERS, SCORE_TO_OPTIONS, DEFAULT_SCORE_TO, DEFAULT_FRICTION } = WEB_HOCKEY_CONSTANTS;

    const tableSize =
        typeof saved.tableSize === 'number' &&
        Number.isInteger(saved.tableSize) &&
        saved.tableSize >= MIN_PLAYERS &&
        saved.tableSize <= MAX_PLAYERS
            ? saved.tableSize
            : 2;
    const scoreToNumber = Number(saved.scoreTo);
    const scoreTo = (SCORE_TO_OPTIONS as readonly number[]).includes(scoreToNumber)
        ? (scoreToNumber as ScoreToOption)
        : DEFAULT_SCORE_TO;
    const puckFriction = isFrictionOption(saved.puckFriction) ? saved.puckFriction : DEFAULT_FRICTION;
    const playerSlots = Array.isArray(saved.playerSlots) ? (saved.playerSlots as PlayerSlot[]) : undefined;

    return { tableSize, scoreTo, puckFriction, playerSlots };
}

export function clearGameCreator(): void {
    try {
        sessionStorage.removeItem(CREATOR_KEY);
        localStorage.removeItem(CREATOR_KEY);
    } catch {
        // ignore
    }
}
