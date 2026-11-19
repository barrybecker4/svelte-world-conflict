import type { GameRecord } from '#lib/server/storage/GameStorage.js';
import type { Player } from '#lib/game/state/GameState.js';
import { createPlayer } from '#lib/server/api-utils.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { AI_PERSONALITIES } from '#lib/game/entities/aiPersonalities.js';
import { getPlayerConfig } from '#lib/game/constants/playerConfigs.js';
import { getAiLevelFromDifficulty } from '#lib/server/ai/AiHeuristics.js';
import { logger } from 'multiplayer-framework/shared';

type PendingSlot = NonNullable<NonNullable<GameRecord['pendingConfiguration']>['playerSlots']>[number];

function getPersonalitiesForLevel(aiDifficulty: string): typeof AI_PERSONALITIES {
    const targetLevel = getAiLevelFromDifficulty(aiDifficulty);
    const matching = AI_PERSONALITIES.filter(p => p.level === targetLevel);
    return matching.length > 0 ? matching : [...AI_PERSONALITIES];
}

function setSlotName(slot: PendingSlot): string {
    const s = slot as PendingSlot & { customName?: string; name?: string };
    return (s.customName || s.name || '').trim();
}

/**
 * Re-add any human configured in a 'Set' slot (the host/creator) who is missing from
 * `game.players`. A 'Set' slot is reserved for a named human, and a host who legitimately
 * leaves reopens their slot (see {@link removePlayerFromPendingGame}), so a 'Set' slot without
 * a player means the roster was corrupted; never let start-game silently drop the host.
 * Prefers the creation-time entry in `worldConflictState.players` (keeps userId etc.).
 */
export function restoreMissingSetSlotPlayers(game: GameRecord, players: Player[]): Player[] {
    const slots = game.pendingConfiguration?.playerSlots ?? [];
    const restored = [...players];
    for (const slot of slots) {
        if (!slot || slot.type !== 'Set') continue;
        if (restored.some(p => p.slotIndex === slot.slotIndex)) continue;

        const original = (game.worldConflictState?.players as Player[] | undefined)?.find(
            p => p?.slotIndex === slot.slotIndex && !p.isAI
        );
        const name = original?.name || setSlotName(slot);
        if (!name) continue;

        const player: Player = original ? { ...original } : createPlayer(name, slot.slotIndex, false);
        logger.warn(
            `[pendingRoster] Game ${game.gameId}: host "${name}" (Set slot ${slot.slotIndex}) was missing from players; restoring`
        );
        restored.push(player);
    }
    return restored.sort((a, b) => a.slotIndex - b.slotIndex);
}

/**
 * Build the final roster for starting a pending game: keep every joined player, restore a missing
 * host, and fill only unoccupied 'Open' slots with AI.
 */
export function fillRemainingSlotsWithAI(game: GameRecord, aiDifficulty: string): Player[] {
    const players = restoreMissingSetSlotPlayers(game, [...game.players]);
    const availablePersonalities = getPersonalitiesForLevel(aiDifficulty);

    if (game.pendingConfiguration?.playerSlots) {
        const activeSlots = game.pendingConfiguration.playerSlots.filter(slot => slot && slot.type !== 'Off');

        for (const slot of activeSlots) {
            const slotIndex = slot.slotIndex;
            if (slot.type === 'Open' && !players.find(p => p.slotIndex === slotIndex)) {
                const personality = availablePersonalities[slotIndex % availablePersonalities.length];
                players.push({
                    id: `ai_${slotIndex}`,
                    slotIndex,
                    name: getPlayerConfig(slotIndex).defaultName,
                    color: getPlayerConfig(slotIndex).colorStart,
                    isAI: true,
                    personality: personality.name
                } as Player);
            }
        }
    } else {
        while (players.length < GAME_CONSTANTS.MAX_PLAYERS) {
            const aiIndex = players.length;
            const personality = availablePersonalities[aiIndex % availablePersonalities.length];
            players.push({
                id: `ai_${aiIndex}`,
                slotIndex: aiIndex,
                name: `AI Player ${aiIndex + 1}`,
                color: getPlayerConfig(aiIndex).colorStart,
                isAI: true,
                personality: personality.name
            } as Player);
        }
    }

    return players.sort((a, b) => a.slotIndex - b.slotIndex);
}

/**
 * Check that a leave request from the waiting room really comes from the seat it names. The
 * client identifies itself only by slot index (from localStorage), so a tab holding another
 * seat's stale/shared identity could otherwise remove that player (e.g. the host in slot 0).
 * `playerName` is optional for backward compatibility with older clients.
 */
export function validatePendingLeaveIdentity(player: Player, playerName: string | undefined): string | null {
    if (playerName === undefined || playerName === null) return null;
    if (player.name.trim().toLowerCase() !== String(playerName).trim().toLowerCase()) {
        return `Slot ${player.slotIndex} belongs to ${player.name}, not ${playerName}`;
    }
    return null;
}

/**
 * Remove a player from a pending game. If they held a 'Set' (host) slot, that slot is reopened so
 * others can join it and start-game does not try to restore a host who chose to leave.
 */
export function removePlayerFromPendingGame(game: GameRecord, slotIndex: number): GameRecord {
    const players = game.players.filter(p => p.slotIndex !== slotIndex);
    const playerSlots = game.pendingConfiguration?.playerSlots;
    const pendingConfiguration =
        game.pendingConfiguration && playerSlots
            ? {
                  ...game.pendingConfiguration,
                  playerSlots: playerSlots.map(slot =>
                      slot && slot.slotIndex === slotIndex && slot.type === 'Set'
                          ? { ...slot, type: 'Open' as PendingSlot['type'], customName: '' }
                          : slot
                  )
              }
            : game.pendingConfiguration;

    return { ...game, players, pendingConfiguration, lastMoveAt: Date.now() };
}
