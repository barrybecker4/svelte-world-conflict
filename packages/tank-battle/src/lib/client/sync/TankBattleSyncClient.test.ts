import { describe, expect, it, vi } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { getStateRng, persistRngState } from '#lib/game/ai/stateRng.js';
import { cloneGameState, TankBattleSyncClient } from './TankBattleSyncClient';

function minimalState(): TankBattleState {
    return createInitialState('test-game', TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID, [
        { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
        { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, difficulty: 'easy' }
    ]);
}

describe('cloneGameState', () => {
    it('produces a deep copy independent of the original', () => {
        const original = minimalState();
        original.tanks[0]!.control.steer = 'left';
        original.tanks[0]!.x = 42;

        const cloned = cloneGameState(original);

        expect(cloned).not.toBe(original);
        expect(cloned.tanks[0]).not.toBe(original.tanks[0]);
        expect(cloned.tanks[0]!.control).not.toBe(original.tanks[0]!.control);
        expect(cloned).toEqual(original);

        cloned.tanks[0]!.x = 99;
        expect(original.tanks[0]!.x).toBe(42);
    });

    it('clones rngState produced by the simulation RNG', () => {
        const state = minimalState();
        state.phase = 'playing';
        const rng = getStateRng(state);
        rng.next();
        persistRngState(state, rng);
        expect(state.rngState).not.toBeNull();

        const cloned = cloneGameState(state);

        expect(cloned.rngState).toEqual(state.rngState);
        expect(cloned.rngState).not.toBe(state.rngState);
        expect(cloned.rngSeed).toBe(state.rngSeed);
    });

    it('clones through a Proxy input (Svelte $props / $state)', () => {
        const original = minimalState();
        original.tanks[0]!.x = 17;
        const proxy = new Proxy(original, {
            get(target, prop, receiver) {
                return Reflect.get(target, prop, receiver);
            }
        }) as TankBattleState;

        const cloned = cloneGameState(proxy);

        expect(cloned).not.toBe(proxy);
        expect(cloned).toEqual(original);
        expect(cloned.tanks[0]!.x).toBe(17);
    });
});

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

    it('steer action does not advance simulation tick', () => {
        const client = new TankBattleSyncClient();
        const initial = minimalState();
        initial.phase = 'playing';
        client.reset(initial);

        const tickBefore = client.getSnapshot().state!.tick;
        const applied = client.applyAction(1, {
            type: 'steer',
            slotIndex: 0,
            direction: 'left'
        });

        expect(applied).toBe('ok');
        expect(client.getSnapshot().state!.tick).toBe(tickBefore);
        expect(client.getSnapshot().state!.tanks[0]!.control.steer).toBe('left');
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
            type: 'tickFrame'
        });

        expect(applied).toBe('ok');
        const after = client.getSnapshot().state;
        expect(after).not.toBe(before);
        expect(after!.countdownTicksRemaining).toBe(initial.countdownTicksRemaining - 1);
        expect(refs.at(-1)).toBe(after);
    });

    it('applyAction passes uncloned prev with pre-mutation values', () => {
        const client = new TankBattleSyncClient();
        const initial = minimalState();
        client.reset(initial);

        const onChange = vi.fn();
        client.onStateChange(onChange);

        const before = client.getSnapshot().state!;
        const tickBefore = before.tick;
        client.applyAction(1, { type: 'tickFrame' });

        expect(onChange).toHaveBeenCalledOnce();
        const [next, prev] = onChange.mock.calls[0]!;
        expect(prev).toBe(before);
        expect(next).not.toBe(prev);
        expect(prev.tick).toBe(tickBefore);
        expect(next.tick).toBe(tickBefore + 1);
    });

    it('applyAction does not mutate the previous state object', () => {
        const client = new TankBattleSyncClient();
        const initial = minimalState();
        initial.phase = 'playing';
        client.reset(initial);

        const before = client.getSnapshot().state!;
        const steerBefore = before.tanks[0]!.control.steer;
        const tickBefore = before.tick;

        client.applyAction(1, { type: 'steer', slotIndex: 0, direction: 'right' });

        expect(before.tanks[0]!.control.steer).toBe(steerBefore);
        expect(before.tick).toBe(tickBefore);
        expect(client.getSnapshot().state!.tanks[0]!.control.steer).toBe('right');
    });

    it('applySnapshot clones incoming state and does not retain caller reference', () => {
        const client = new TankBattleSyncClient();
        client.reset(minimalState());

        const authoritative = minimalState();
        authoritative.countdownTicksRemaining = 99;
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.applySnapshot(authoritative, 2);

        expect(client.getSnapshot().state).not.toBe(authoritative);
        expect(client.getSnapshot().state?.countdownTicksRemaining).toBe(99);
        expect(onChange).toHaveBeenCalledOnce();

        authoritative.countdownTicksRemaining = 1;
        expect(client.getSnapshot().state?.countdownTicksRemaining).toBe(99);
    });

    it('applySnapshot passes previous state reference without cloning it', () => {
        const client = new TankBattleSyncClient();
        const initial = minimalState();
        client.reset(initial);

        const before = client.getSnapshot().state!;
        const onChange = vi.fn();
        client.onStateChange(onChange);

        const authoritative = minimalState();
        authoritative.actionSeq = 3;
        client.applySnapshot(authoritative, 3);

        expect(onChange).toHaveBeenCalledOnce();
        const [, prev] = onChange.mock.calls[0]!;
        expect(prev).toBe(before);
    });

    it('getSnapshot no longer exposes prevState', () => {
        const client = new TankBattleSyncClient();
        client.reset(minimalState());
        expect(client.getSnapshot()).not.toHaveProperty('prevState');
    });

    it('reset succeeds when initial state is a Proxy (Svelte $props)', () => {
        const initial = minimalState();
        const proxy = new Proxy(initial, {
            get(target, prop, receiver) {
                return Reflect.get(target, prop, receiver);
            }
        }) as TankBattleState;

        const client = new TankBattleSyncClient();
        const onChange = vi.fn();
        client.onStateChange(onChange);

        expect(() => client.reset(proxy)).not.toThrow();
        expect(onChange).toHaveBeenCalledOnce();
        expect(client.getSnapshot().state?.phase).toBe('countdown');
    });

    it('applies countdown tick actions after reset from a Proxy initial state', () => {
        const initial = minimalState();
        const proxy = new Proxy(initial, {
            get(target, prop, receiver) {
                return Reflect.get(target, prop, receiver);
            }
        }) as TankBattleState;

        const client = new TankBattleSyncClient();
        client.reset(proxy);

        const ticksBefore = client.getSnapshot().state!.countdownTicksRemaining;
        expect(client.applyAction(1, { type: 'tickFrame' })).toBe('ok');
        expect(client.getSnapshot().state!.countdownTicksRemaining).toBe(ticksBefore - 1);
    });

    it('applySnapshot recovers after a seq gap', () => {
        const client = new TankBattleSyncClient();
        client.reset(minimalState());

        expect(client.applyAction(5, { type: 'tickFrame' })).toBe('gap');

        const authoritative = minimalState();
        authoritative.actionSeq = 5;
        authoritative.countdownTicksRemaining = 10;
        client.applySnapshot(authoritative, 5);

        expect(client.getSnapshot().localSeq).toBe(5);
        expect(client.getSnapshot().state?.countdownTicksRemaining).toBe(10);
    });
});
