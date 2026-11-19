import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import type { FrictionOption, ScoreToOption } from '#lib/game/constants/gameConstants.js';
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

export function saveGameCreator(gameId: string, info: GameCreatorInfo): void {
    try {
        localStorage.setItem(CREATOR_KEY, JSON.stringify({ gameId, ...info }));
    } catch (error) {
        logger.error('Error saving game creator:', error);
    }
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    try {
        const raw = localStorage.getItem(CREATOR_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw) as { gameId: string } & GameCreatorInfo;
        if (stored.gameId !== gameId) return null;
        const { gameId: _g, ...data } = stored;
        return data;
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
 * Resolve which slot this browser controls. Prefers a valid saved creator record, then
 * matching player name, then the sole human in a skirmish.
 */
export function resolveLocalSlotIndex(gameId: string, players: SlotPlayer[]): number | null {
    const creator = loadGameCreator(gameId);
    if (creator && players.some(p => p.slotIndex === creator.playerSlotIndex)) {
        return creator.playerSlotIndex;
    }

    const name = loadPlayerName();
    if (name) {
        const byName = players.find(p => !p.isAI && p.name === name);
        if (byName) {
            persistLocalSlot(gameId, byName, false);
            return byName.slotIndex;
        }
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
        sessionStorage.setItem(
            LOCAL_CHECKPOINT_KEY,
            JSON.stringify({ gameId, state, savedAt: Date.now() })
        );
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
        return raw ? (JSON.parse(raw) as WebHockeyGameConfiguration) : null;
    } catch {
        return null;
    }
}

export function clearGameCreator(): void {
    try {
        localStorage.removeItem(CREATOR_KEY);
    } catch {
        // ignore
    }
}
