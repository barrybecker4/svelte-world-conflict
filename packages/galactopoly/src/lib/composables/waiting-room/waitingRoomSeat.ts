import type { JoinGameResult } from 'shared-ui';

/**
 * WaitingRoomShell rejects joins unless `success` is true, and only enters an
 * auto-started game when `gameStarted` is forwarded from the join response.
 */
export function buildWaitingRoomJoinResult(
    slotIndex: number,
    name: string,
    gameStarted?: boolean
): JoinGameResult {
    return {
        success: true,
        player: { slotIndex, name },
        ...(gameStarted === true ? { gameStarted: true } : {})
    };
}
