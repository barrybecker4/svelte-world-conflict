import type { GameUiPhase } from 'multiplayer-framework/shared';
import type { WaitingRoomPollMode } from './useWaitingRoomSync';

/** Poll while waiting, playing, and completed (so rematchGameId can arrive). */
export function namedSeatSyncPollMode(uiPhase: GameUiPhase): WaitingRoomPollMode {
    if (uiPhase === 'waiting') return 'waiting';
    if (uiPhase === 'playing' || uiPhase === 'completed') return 'playing';
    return 'none';
}
