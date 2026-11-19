/**
 * Composable for managing slot information in waiting room
 */
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
import { loadGameCreator } from '#lib/client/stores/clientStorage.js';

export interface SlotInfo {
    slotIndex: number;
    type: 'creator' | 'ai' | 'open' | 'taken' | null;
    name: string;
}

export function useSlotInfo(gameId: string | (() => string), game: { value: PendingGameData | null }) {
    const getGameId = typeof gameId === 'function' ? gameId : () => gameId;
    function getSlotInfo(slotIndex: number): SlotInfo | null {
        if (!game.value?.pendingConfiguration?.playerSlots) {
            // Fallback: show players if no pendingConfiguration
            const player = game.value?.players?.find((p: any) => p.slotIndex === slotIndex);
            return player ? { slotIndex, type: 'taken', name: player.name } : null;
        }

        const slot = game.value.pendingConfiguration.playerSlots[slotIndex];
        if (!slot) return null;

        if (slot.type === 'Set') {
            const player = game.value.players?.find((p: any) => p.slotIndex === slotIndex);
            return {
                slotIndex,
                type: 'creator',
                name: player?.name || slot.name || slot.defaultName || `Player ${slotIndex + 1}`
            };
        }

        if (slot.type === 'AI') {
            return {
                slotIndex,
                type: 'ai',
                name: slot.name || slot.defaultName || `AI ${slotIndex + 1}`
            };
        }

        if (slot.type === 'Open') {
            const player = game.value.players?.find((p: any) => p.slotIndex === slotIndex);
            if (player) {
                return {
                    slotIndex,
                    type: 'taken',
                    name: player.name
                };
            }
            return {
                slotIndex,
                type: 'open',
                name: 'Open Slot'
            };
        }

        return null;
    }

    function getAllSlots(): SlotInfo[] {
        if (!game.value?.pendingConfiguration?.playerSlots) {
            // Fallback: return players
            return (
                game.value?.players
                    ?.map((p: any) => {
                        const slotInfo = getSlotInfo(p.slotIndex);
                        return slotInfo ? { ...slotInfo, slotIndex: p.slotIndex } : null;
                    })
                    .filter((s): s is SlotInfo => s !== null) || []
            );
        }

        return game.value.pendingConfiguration.playerSlots
            .map((slot, index) => {
                const slotInfo = getSlotInfo(index);
                if (!slotInfo) return null;
                return {
                    ...slotInfo,
                    slotIndex: slot.slotIndex ?? index
                };
            })
            .filter((s): s is SlotInfo => s !== null && s.type !== null);
    }

    function countSeatedPlayers(): number {
        if (!game.value?.pendingConfiguration?.playerSlots) {
            // Fallback: count existing players
            return game.value?.players?.length || 0;
        }

        let count = 0;
        game.value.pendingConfiguration.playerSlots.forEach((slot: any, slotIndex: number) => {
            if (slot.type === 'Set' || slot.type === 'AI') {
                // Count Set (creator) and AI slots
                count++;
            } else if (slot.type === 'Open') {
                // Count if a player has joined this open slot
                const player = game.value?.players?.find((p: any) => p.slotIndex === slotIndex);
                if (player) {
                    count++;
                }
            }
        });
        return count;
    }

    function checkIfCreator(): boolean {
        const currentPlayer = loadGameCreator(getGameId());
        if (game.value && currentPlayer && currentPlayer.playerSlotIndex !== undefined) {
            // Check if the current player's slot is a "Set" type slot (creator slot)
            const slot = game.value.pendingConfiguration?.playerSlots?.[currentPlayer.playerSlotIndex];
            return slot?.type === 'Set';
        }
        return false;
    }

    function countOpenSlots(): number {
        if (!game.value?.pendingConfiguration?.playerSlots) {
            return 0;
        }

        let count = 0;
        game.value.pendingConfiguration.playerSlots.forEach((slot: any, index: number) => {
            if (slot.type === 'Open') {
                const resolvedIndex = slot.slotIndex ?? index;
                const player = game.value?.players?.find((p: any) => p.slotIndex === resolvedIndex);
                if (!player) {
                    count++;
                }
            }
        });
        return count;
    }

    return {
        getSlotInfo,
        getAllSlots,
        countSeatedPlayers,
        checkIfCreator,
        countOpenSlots
    };
}
