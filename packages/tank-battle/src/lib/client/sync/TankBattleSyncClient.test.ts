import { describe, expect, it, vi } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';
import { TankBattleSyncClient } from './TankBattleSyncClient';

function minimalState(): TankBattleState {
    return createInitialState('test-game', TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID, [
        { slotIndex: 0, name: 'A', color: '#f00', type: 'human' },
        { slotIndex: 1, name: 'B', color: '#0f0', type: 'ai', aiDifficulty: 'easy' }
    ]);
}

describe('TankBattleSyncClient', () => {
    it('notifies listeners registered before reset', () => {
        const client = new TankBattleSyncClient();
        const initial = minimalState();
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.reset(initial);

        expect(onChange).toHaveBeenCalledOnce();
        expect(onChange.mock.calls[0]![0]).not.toBe(initial);
        expect(onChange.mock.calls[0]![0].actionSeq).toBe(0);
    });

    it('applyAction emits a new state reference each tick', () => {
        const client = new TankBattleSyncClient();
        const initial = minimalState();
        client.reset(initial);

        const refs: TankBattleState[] = [];
        client.onStateChange(state => {
            refs.push(state);
        });

        const before = client.getSnapshot().state;
        const applied = client.applyAction(1, {
            type: 'tickFrame',
            tick: 0,
            inputs: []
        });

        expect(applied).toBe(true);
        const after = client.getSnapshot().state;
        expect(after).not.toBe(before);
        expect(after!.countdownTicksRemaining).toBe(initial.countdownTicksRemaining - 1);
        expect(refs.at(-1)).toBe(after);
    });

    it('resync applies authoritative snapshot from API-shaped payload', async () => {
        const client = new TankBattleSyncClient();
        client.reset(minimalState());

        const authoritative = minimalState();
        authoritative.actionSeq = 5;
        authoritative.countdownTicksRemaining = 10;

        await client.resyncFromRoom(async () => ({
            status: 'ACTIVE',
            gameId: 'test-game',
            gameState: authoritative
        }), 'test-game');

        expect(client.getSnapshot().localSeq).toBe(5);
        expect(client.getSnapshot().state?.countdownTicksRemaining).toBe(10);
    });
});
