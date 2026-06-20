import { describe, expect, it, vi } from 'vitest';
import {
    computeStateUpdateEffects,
    connectTankBattleRoom,
    didPhaseJustFinish,
    formatCountdownText,
    isPlayerSpectating,
    isStaleStateUpdate
} from './tankBattleSession';
import type { TankBattleState, TankState } from '$lib/game/entities/gameTypes';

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
