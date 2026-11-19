import type { GameRecord } from '@dnd/game-core/types';
import type { DmPhase } from '#lib/client/dmPhase.js';
import type { GameUiPhase } from '#lib/client/composables/createDmSessionCallbacks.js';
import { computePendingLevelUp, hasIncompletePendingLevelUp } from '@dnd/game-core/sheet/progression/pendingLevelUp';

export type PendingLevelUpResyncInput = {
    game: GameRecord;
    uiPhase: GameUiPhase;
    dmPhase: DmPhase;
    playerSlot: number;
    pendingResyncKey: string | null;
};

export type PendingLevelUpResyncDecision = { type: 'skip' } | { type: 'resync'; key: string } | { type: 'clearKey' };

export function decidePendingLevelUpResync(input: PendingLevelUpResyncInput): PendingLevelUpResyncDecision {
    if (input.uiPhase !== 'playing' || input.dmPhase !== 'idle') return { type: 'skip' };
    const sheetId = String(input.playerSlot);
    const sheet = input.game.dnd.sheets[sheetId];
    if (!sheet || hasIncompletePendingLevelUp(input.game, sheetId)) return { type: 'skip' };
    const expected = computePendingLevelUp(sheet);
    if (!expected) return { type: 'skip' };
    const key = `${sheetId}:${expected.targetLevel}`;
    if (input.pendingResyncKey === key) return { type: 'skip' };
    return { type: 'resync', key };
}
