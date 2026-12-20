/**
 * Shared utilities for game starting logic
 */

import type { AiDifficulty, GameRecord, PlayerRecord, PlayerSetup, PlayerSlot } from '#lib/game/types.js';
import { DEFAULT_AI_STANCE } from '#lib/game/constants/index.js';
import { getRandomAISetup } from '#lib/game/ai/aiSetup.js';
import { createInitialGameStateFromSlots } from '#lib/game/state/gameStateFactory.js';
import { assignSimulationSeedToGameState } from '#lib/game/simulation/simulationRng.js';
import { generatePlayerId } from '#lib/server/api-utils.js';
import { findDuplicatePlayerName, logger, type PlayerLike } from 'multiplayer-framework/shared';

/**
 * Convert player slots to active slots (filter out unfilled Open slots, convert filled Open to Set)
 */
export function convertSlotsToActive(playerSlots: PlayerSlot[], players: PlayerRecord[]): PlayerSlot[] {
    const playerBySlot = new Map<number, PlayerRecord>();
    for (const p of players) {
        if (typeof p.slotIndex === 'number') playerBySlot.set(p.slotIndex, p);
    }
    return playerSlots
        .filter(s => {
            if (s.type === 'Off' || s.type === 'Disabled') return false;
            return s.type !== 'Open' || playerBySlot.has(s.slotIndex);
        })
        .map(s => {
            if (s.type === 'Open' && playerBySlot.has(s.slotIndex)) {
                const slotPlayer = playerBySlot.get(s.slotIndex);
                return {
                    ...s,
                    type: 'Set' as const,
                    name: slotPlayer?.name || s.name
                };
            }
            return s;
        });
}

function makeUniqueAiName(baseName: string, existingPlayers: PlayerRecord[]): string {
    const asPlayerLike = existingPlayers as unknown as PlayerLike[];
    if (!findDuplicatePlayerName(baseName, asPlayerLike)) return baseName;
    for (let i = 2; i <= 1000; i++) {
        const candidate = `${baseName} (${i})`;
        if (!findDuplicatePlayerName(candidate, asPlayerLike)) return candidate;
    }
    // Extremely unlikely fallback; still return something deterministic-ish.
    return `${baseName} (${Date.now()})`;
}

/**
 * Start-anyway helper: convert any unfilled Open slots into easy AI players.
 *
 * This avoids starting a game with fewer players than configured, and prevents
 * the "no other player" scenario by ensuring every slot is occupied.
 */
export function fillUnfilledOpenSlotsWithEasyAi(game: GameRecord): void {
    if (game.status !== 'PENDING') {
        throw new Error(`Game is not in PENDING status (current: ${game.status})`);
    }
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    const playerSlots = game.pendingConfiguration.playerSlots;
    const existingPlayers = game.players;

    const occupiedSlotIndexes = new Set<number>(
        existingPlayers.map(p => p.slotIndex).filter((idx): idx is number => typeof idx === 'number')
    );

    const unfilledOpenSlots = playerSlots.filter(s => s.type === 'Open' && !occupiedSlotIndexes.has(s.slotIndex));

    if (unfilledOpenSlots.length === 0) {
        return;
    }

    if (!game.playerSetups) {
        game.playerSetups = new Map<number, PlayerSetup>();
    }

    const difficulty: AiDifficulty = 'easy';

    for (const slot of unfilledOpenSlots) {
        const baseName = `AI ${slot.slotIndex + 1}`;
        const name = makeUniqueAiName(baseName, existingPlayers);

        const aiPlayer: PlayerRecord = {
            playerId: generatePlayerId(),
            name,
            isAI: true,
            joinedAt: Date.now(),
            slotIndex: slot.slotIndex
        };

        existingPlayers.push(aiPlayer);

        // Convert the slot itself into an AI slot so downstream helpers can
        // infer setup/name consistently.
        slot.type = 'AI';
        slot.name = slot.name || name;
        slot.difficulty = difficulty;

        if (!game.playerSetups.has(slot.slotIndex)) {
            game.playerSetups.set(slot.slotIndex, getRandomAISetup(name, difficulty));
        }
    }

    // Keep config metadata roughly accurate for the started game.
    game.pendingConfiguration.settings.aiPlayerCount = existingPlayers.filter(p => p.isAI).length;
    game.pendingConfiguration.settings.aiDifficulty = difficulty;
}

/**
 * Ensure all players have setups (fail fast if missing)
 * Throws error if any human player is missing a setup
 */
export function ensurePlayerSetups(
    players: PlayerRecord[],
    playerSetups: Map<number, PlayerSetup> | undefined,
    activeSlots: PlayerSlot[]
): Map<number, PlayerSetup> {
    const setups = playerSetups || new Map<number, PlayerSetup>();

    // Check all human players have setups (fail fast)
    for (const player of players) {
        if (!player.isAI && player.slotIndex !== undefined) {
            if (!setups.has(player.slotIndex)) {
                throw new Error(`Player setup missing for slot ${player.slotIndex} (player: ${player.name})`);
            }
        }
    }

    // For AI players, create random setups from slot info if missing
    for (const player of players) {
        if (player.isAI && player.slotIndex !== undefined && !setups.has(player.slotIndex)) {
            const aiSlot = activeSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
            const companyName = player.name || aiSlot?.name || `AI Company ${player.slotIndex + 1}`;
            setups.set(
                player.slotIndex,
                getRandomAISetup(companyName, aiSlot?.difficulty ?? 'medium', aiSlot?.aiCompanyPreset)
            );
        }
    }

    return setups;
}

/**
 * Determine if game should auto-start (all open slots filled and minimum players met)
 */
export function shouldAutoStartGame(game: GameRecord): boolean {
    if (game.status !== 'PENDING' || !game.pendingConfiguration) {
        return false;
    }

    return (
        game.players.length >= 2 &&
        game.pendingConfiguration.playerSlots.every(slot => {
            if (slot.type === 'AI' || slot.type === 'Off' || slot.type === 'Disabled') return true;
            return (
                game.players.some(p => !p.isAI && p.slotIndex === slot.slotIndex) &&
                !!game.playerSetups?.has(slot.slotIndex)
            );
        })
    );
}

/**
 * Initialize game state and update game record for starting
 */
export function initializeGameForStart(
    game: GameRecord,
    activeSlots: PlayerSlot[],
    playerSetups: Map<number, PlayerSetup>
): void {
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    if (activeSlots.length < 2) {
        throw new Error('At least 2 players are required to start the game');
    }

    // Create game state with only active slots (no unfilled open slots)
    const gameState = createInitialGameStateFromSlots(
        game.pendingConfiguration.settings,
        activeSlots,
        game.players,
        playerSetups
    );

    for (const company of gameState.companies.values()) {
        if (!company.isAI) continue;
        const d = company.aiDifficulty ?? 'medium';
        const s = company.aiStance ?? DEFAULT_AI_STANCE;
        const p = company.aiCompanyPreset ?? 'none';
        logger.info(`[into-the-singularity] AI company: ${company.name} difficulty=${d} stance=${s} preset=${p}`);
    }

    // Update game record
    game.status = 'ACTIVE';
    game.gameState = gameState;
    assignSimulationSeedToGameState(gameState, game.gameId);
    game.startedAt = Date.now();
    delete game.pendingConfiguration;
    delete game.playerSetups;
}

/**
 * Validate start request (throws on error)
 */
export function validateStartRequest(game: GameRecord): void {
    if (game.status !== 'PENDING') {
        throw new Error(`Game is not in PENDING status (current: ${game.status})`);
    }
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }
}

/**
 * Prepare active slots from game configuration
 */
export function prepareActiveSlots(game: GameRecord): PlayerSlot[] {
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }
    return convertSlotsToActive(game.pendingConfiguration.playerSlots, game.players);
}
