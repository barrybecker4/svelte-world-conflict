import { createClientStorage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerSlot, ScorchedEarthFade } from '$lib/game/entities/gameTypes';
import type { ArenaId } from '$lib/game/maps/arenaDefs';

export interface GameCreatorInfo {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
}

export interface WarfrontGameConfiguration {
    playerSlots?: PlayerSlot[];
    arenaId?: ArenaId;
    fogOfWar?: boolean;
    gameSpeed?: number;
    unitCap?: number;
    scorchedEarthFade?: ScorchedEarthFade;
}

const CREATOR_KEY = 'wf_creator';
const GAME_CONFIG_KEY = 'wf_game_config';
const storage = createClientStorage({ prefix: 'wf_' });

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

/**
 * Resolve which slot this browser controls. Prefers the saved creator record, then
 * matching player name, then the sole human in a skirmish.
 */
export function resolveLocalSlotIndex(
    gameId: string,
    players: Array<{ slotIndex: number; name: string; isAI: boolean }>
): number | null {
    const creator = loadGameCreator(gameId);
    if (creator) return creator.playerSlotIndex;

    const name = loadPlayerName();
    if (name) {
        const byName = players.find(p => !p.isAI && p.name === name);
        if (byName) {
            saveGameCreator(gameId, {
                playerId: String(byName.slotIndex),
                playerSlotIndex: byName.slotIndex,
                playerName: byName.name,
                isCreator: false
            });
            return byName.slotIndex;
        }
    }

    const humans = players.filter(p => !p.isAI);
    if (humans.length === 1) {
        const only = humans[0]!;
        saveGameCreator(gameId, {
            playerId: String(only.slotIndex),
            playerSlotIndex: only.slotIndex,
            playerName: only.name,
            isCreator: true
        });
        return only.slotIndex;
    }

    return null;
}

export function saveGameConfiguration(config: WarfrontGameConfiguration): void {
    try {
        localStorage.setItem(GAME_CONFIG_KEY, JSON.stringify(config));
    } catch (error) {
        logger.error('Error saving game config:', error);
    }
}

export function loadGameConfiguration(): WarfrontGameConfiguration | null {
    try {
        const raw = localStorage.getItem(GAME_CONFIG_KEY);
        return raw ? (JSON.parse(raw) as WarfrontGameConfiguration) : null;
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
