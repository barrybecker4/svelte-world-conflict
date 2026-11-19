import { leaveWaitingRoomGame, startWaitingRoomGame } from '#lib/composables/waitingRoomApi.js';
import { clearWaitingRoomCreator } from '#lib/composables/waiting-room/waitingRoomCreator.js';

export function requireWaitingRoomActiveStatus(status: string | undefined): void {
    if (status === 'ACTIVE') return;
    throw new Error('Game did not enter ACTIVE state');
}

export async function performStartWaitingRoomGame(gameId: string): Promise<void> {
    const result = await startWaitingRoomGame(gameId);
    requireWaitingRoomActiveStatus(result.status);
}

export async function performLeaveWaitingRoomRequest(
    gameId: string,
    playerId: string
): Promise<{ serverError?: string }> {
    const leaveResult = await leaveWaitingRoomGame(gameId, playerId);
    if (leaveResult == null) {
        clearWaitingRoomCreator(gameId);
        return {};
    }
    if (leaveResult.error) {
        return { serverError: leaveResult.error };
    }
    return {};
}
