import { WARFRONT_CONSTANTS, type GamePhase } from '$lib/game/constants/gameConstants';
import type { WarfrontState } from '$lib/game/entities/gameTypes';

export {
    computeStateUpdateEffects,
    isLocalBuildHumActive,
    type StateUpdateEffects
} from '$lib/client/gameSession/stateUpdateEffects';

export function isPlayerSpectating(localSlotIndex: number | null, state: WarfrontState): boolean {
    if (localSlotIndex === null) return false;
    const player = state.players.find(p => p.slotIndex === localSlotIndex);
    return player !== undefined && player.eliminated;
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / WARFRONT_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}

export interface ConnectRoomResult {
    roomError: string | null;
}

export async function connectWarfrontRoom(options: {
    gameId: string;
    loadGame: (gameId: string) => Promise<unknown>;
    connectRoom: (gameId: string, localSlotIndex: number | null) => Promise<void>;
    isRoomConnected: () => boolean;
    localSlotIndex: number | null;
}): Promise<ConnectRoomResult> {
    try {
        await options.loadGame(options.gameId);
    } catch (error) {
        return {
            roomError: `Failed to load game: ${error instanceof Error ? error.message : 'unknown error'}`
        };
    }

    try {
        await options.connectRoom(options.gameId, options.localSlotIndex);
    } catch (error) {
        return {
            roomError: `Room WebSocket connect failed: ${error instanceof Error ? error.message : 'unknown error'}`
        };
    }

    if (!options.isRoomConnected()) {
        return {
            roomError:
                'Not connected to room worker. Run npm run dev -w warfront from the repo root and confirm the ROOM process is up.'
        };
    }

    return { roomError: null };
}
