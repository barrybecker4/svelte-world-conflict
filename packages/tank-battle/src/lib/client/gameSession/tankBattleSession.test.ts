import { describe, expect, it, vi } from 'vitest';
import {
    computeStateUpdateEffects,
    connectTankBattleRoom,
    describeLocalTankMotionChange,
    didPhaseJustFinish,
    formatCountdownText,
    isPlayerSpectating,
    isStaleStateUpdate,
    mergeDisplayState
} from './tankBattleSession';
import type { TankBattleState, TankState } from '$lib/game/entities/gameTypes';
import type { PositionSnapshot } from '$lib/client/interpolation/snapshotInterpolation';

function minimalState(overrides: Partial<TankBattleState> = {}): TankBattleState {
    return {
        phase: 'playing',
        bullets: [],
        eliminated: [],
        tanks: {} as Record<number, TankState>,
        players: [],
        walls: [],
        arenaWidth: 800,
        arenaHeight: 600,
        tick: 0,
        ...overrides
    } as TankBattleState;
}

describe('tankBattleSession', () => {
    it('detects spectating when local tank is dead', () => {
        const tanks: Record<number, TankState> = {
            0: { slotIndex: 0, alive: false } as TankState
        };
        expect(isPlayerSpectating(0, tanks)).toBe(true);
        expect(isPlayerSpectating(null, tanks)).toBe(false);
        expect(isPlayerSpectating(1, tanks)).toBe(false);
    });

    it('formats countdown text', () => {
        expect(formatCountdownText('playing', undefined, Date.now())).toBe('');
        expect(formatCountdownText('countdown', Date.now() + 2500, Date.now())).toBe('3');
        expect(formatCountdownText('countdown', 1000, 1000)).toBe('GO!');
    });

    it('detects phase finish transition', () => {
        expect(didPhaseJustFinish('playing', 'finished')).toBe(true);
        expect(didPhaseJustFinish('finished', 'finished')).toBe(false);
    });

    it('treats lower ticks as stale but allows equal or higher ticks through', () => {
        expect(isStaleStateUpdate(10, 9)).toBe(true);
        expect(isStaleStateUpdate(10, 10)).toBe(false);
        expect(isStaleStateUpdate(10, 11)).toBe(false);
    });

    it('merges event-state health/alive with position-snapshot motion', () => {
        const event = minimalState({
            tanks: {
                0: {
                    slotIndex: 0,
                    x: 1,
                    y: 1,
                    angle: 0,
                    vx: 0,
                    vy: 0,
                    health: 80,
                    maxHealth: 100,
                    alive: true
                } as TankState
            },
            bullets: [{ id: 'b1', x: 1, y: 1, vx: 1, vy: 0, ownerId: 0, age: 5 }]
        });
        const position: PositionSnapshot = {
            tick: 5,
            tanks: { 0: { x: 50, y: 60, angle: 1.5, vx: 2, vy: 3 } },
            bullets: [
                { id: 'b1', x: 10, y: 20 },
                { id: 'b2', x: 30, y: 40 }
            ]
        };

        const merged = mergeDisplayState(event, position);

        expect(merged.tanks[0]).toMatchObject({ x: 50, y: 60, angle: 1.5, vx: 2, vy: 3, health: 80, alive: true });
        expect(merged.bullets).toHaveLength(2);
        expect(merged.bullets[0]).toMatchObject({ id: 'b1', x: 10, y: 20, age: 5 });
        expect(merged.bullets[1]).toMatchObject({ id: 'b2', x: 30, y: 40, ownerId: 0 });
    });

    it('keeps a tank as-is when the position snapshot has no entry for its slot', () => {
        const event = minimalState({
            tanks: {
                0: {
                    slotIndex: 0,
                    x: 1,
                    y: 1,
                    angle: 0,
                    vx: 0,
                    vy: 0,
                    health: 80,
                    maxHealth: 100,
                    alive: true
                } as TankState
            }
        });
        const position: PositionSnapshot = { tick: 5, tanks: {}, bullets: [] };

        const merged = mergeDisplayState(event, position);
        expect(merged.tanks[0]).toMatchObject({ x: 1, y: 1, health: 80 });
    });

    it('returns null when there is no previous motion to compare against', () => {
        expect(describeLocalTankMotionChange(null, { x: 0, y: 0, vx: 0, vy: 0 }, 50, 50)).toBeNull();
    });

    it('returns null when velocity is unchanged and position matches dead-reckoning', () => {
        const prev = { x: 0, y: 0, vx: 4, vy: 0 };
        const next = { x: 4, y: 0, vx: 4, vy: 0 }; // exactly 1 tick of travel at vx=4
        expect(describeLocalTankMotionChange(prev, next, 50, 50)).toBeNull();
    });

    it('flags a velocity change', () => {
        const prev = { x: 0, y: 0, vx: 0, vy: 0 };
        const next = { x: 0, y: 0, vx: 4, vy: 0 };
        const result = describeLocalTankMotionChange(prev, next, 50, 50);
        expect(result).toContain('velocity (0.0,0.0) -> (4.0,0.0)');
    });

    it('flags a position correction beyond dead-reckoning prediction', () => {
        const prev = { x: 0, y: 0, vx: 4, vy: 0 };
        const next = { x: 50, y: 0, vx: 4, vy: 0 }; // way beyond predicted x=4
        const result = describeLocalTankMotionChange(prev, next, 50, 50);
        expect(result).toContain('position corrected by');
    });

    it('computes fire sound and finish effects', () => {
        const seen = new Set<number>();
        const prev = minimalState({ phase: 'playing', bullets: [] });
        const next = minimalState({ phase: 'finished', bullets: [{ id: 'b1' } as never] });

        const effects = computeStateUpdateEffects(prev, next, seen);
        expect(effects.playFireSound).toBe(true);
        expect(effects.justFinished).toBe(true);
    });
});

describe('connectTankBattleRoom', () => {
    const baseOptions = {
        gameId: 'game-1',
        localSlotIndex: 0,
        connectRoom: vi.fn().mockResolvedValue(undefined),
        isRoomConnected: vi.fn().mockReturnValue(true)
    };

    it('returns roomError when loadGame throws', async () => {
        const result = await connectTankBattleRoom({
            ...baseOptions,
            loadGame: vi.fn().mockRejectedValue(new Error('not found'))
        });
        expect(result.roomError).toMatch(/Failed to load game/);
        expect(result.roomError).toMatch(/not found/);
    });

    it('returns roomError when connectRoom throws', async () => {
        const result = await connectTankBattleRoom({
            ...baseOptions,
            loadGame: vi.fn().mockResolvedValue({}),
            connectRoom: vi.fn().mockRejectedValue(new Error('timeout'))
        });
        expect(result.roomError).toMatch(/Room WebSocket connect failed/);
        expect(result.roomError).toMatch(/timeout/);
    });

    it('returns roomError when isRoomConnected returns false after connect', async () => {
        const result = await connectTankBattleRoom({
            ...baseOptions,
            loadGame: vi.fn().mockResolvedValue({}),
            connectRoom: vi.fn().mockResolvedValue(undefined),
            isRoomConnected: vi.fn().mockReturnValue(false)
        });
        expect(result.roomError).toBeTruthy();
        expect(result.roomError).toMatch(/Not connected/);
    });

    it('returns roomError: null on success', async () => {
        const result = await connectTankBattleRoom({
            ...baseOptions,
            loadGame: vi.fn().mockResolvedValue({}),
            connectRoom: vi.fn().mockResolvedValue(undefined),
            isRoomConnected: vi.fn().mockReturnValue(true)
        });
        expect(result.roomError).toBeNull();
    });

    it('includes unknown error type in message without crashing', async () => {
        const result = await connectTankBattleRoom({
            ...baseOptions,
            loadGame: vi.fn().mockRejectedValue('string error')
        });
        expect(result.roomError).toMatch(/unknown error/);
    });
});
