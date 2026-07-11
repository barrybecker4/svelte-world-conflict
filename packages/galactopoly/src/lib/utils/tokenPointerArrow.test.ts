import { describe, it, expect } from 'vitest';
import {
    shouldShowTokenArrow,
    getTokenArrowPosition,
    getAnimPhaseForSlot,
    resolveActiveMovementAnimation,
    snapshotActiveMovement,
    getArrowPositionFromSnapshot
} from './tokenPointerArrow';

function anim(
    overrides: Partial<{
        playerSlotIndex: number;
        timestamp: number;
        fromPosition: number;
        toPosition: number;
        phase: 'queued' | 'dice-rolling' | 'moving' | 'done';
        currentPosition: number;
        targetPosition: number;
    }> = {}
) {
    const fromPosition = overrides.fromPosition ?? 5;
    const toPosition = overrides.toPosition ?? 12;
    return {
        replay: {
            playerSlotIndex: overrides.playerSlotIndex ?? 0,
            timestamp: overrides.timestamp ?? 1,
            fromPosition,
            toPosition
        },
        phase: overrides.phase ?? ('dice-rolling' as const),
        currentPosition: overrides.currentPosition ?? fromPosition,
        targetPosition: overrides.targetPosition ?? toPosition
    };
}

describe('shouldShowTokenArrow', () => {
    it('is visible for pre-roll / dice-rolling / done, hidden while moving', () => {
        expect(shouldShowTokenArrow({ turnSlot: 2, animPhase: null })).toBe(true);
        expect(shouldShowTokenArrow({ turnSlot: 0, animPhase: 'dice-rolling' })).toBe(true);
        expect(shouldShowTokenArrow({ turnSlot: 1, animPhase: 'moving' })).toBe(false);
        expect(shouldShowTokenArrow({ turnSlot: 1, animPhase: 'done' })).toBe(true);
    });

    it('is hidden when the turn player is eliminated', () => {
        expect(shouldShowTokenArrow({ turnSlot: 3, eliminatedPlayers: [3], animPhase: null })).toBe(false);
    });
});

describe('getTokenArrowPosition', () => {
    it('uses effective positions for the turn slot', () => {
        expect(getTokenArrowPosition(1, { 0: 5, 1: 22 }, 0)).toBe(22);
        expect(getTokenArrowPosition(9, { 0: 5 }, 0)).toBe(0);
    });
});

describe('resolveActiveMovementAnimation', () => {
    it('ignores queued waiting replays in favor of the playing move', () => {
        const playing = anim({ phase: 'dice-rolling', timestamp: 1 });
        const waiting = anim({ phase: 'queued', timestamp: 2, fromPosition: 12, toPosition: 18 });
        expect(resolveActiveMovementAnimation([playing, waiting])).toBe(playing);
    });

    it('keeps pinning through done so arrow stays on destination after land', () => {
        const done = anim({ playerSlotIndex: 1, phase: 'done', fromPosition: 10, toPosition: 22 });
        const nextQueued = anim({ playerSlotIndex: 2, phase: 'queued', timestamp: 2, fromPosition: 3 });
        expect(resolveActiveMovementAnimation([done, nextQueued])).toBe(done);
    });

    it('falls back to oldest queued during start gaps', () => {
        const later = anim({ playerSlotIndex: 1, phase: 'queued', timestamp: 20, fromPosition: 8 });
        const earlier = anim({ playerSlotIndex: 0, phase: 'queued', timestamp: 10, fromPosition: 5 });
        expect(resolveActiveMovementAnimation([later, earlier])).toBe(earlier);
    });
});

describe('snapshotActiveMovement + bookend positions', () => {
    it('snapshots so Object.is changes when phase mutates in place', () => {
        const live = anim({ phase: 'dice-rolling', fromPosition: 5, toPosition: 12 });
        const first = snapshotActiveMovement(live);
        live.phase = 'moving';
        live.currentPosition = 6;
        const second = snapshotActiveMovement(live);
        live.phase = 'done';
        live.currentPosition = 12;
        const third = snapshotActiveMovement(live);

        expect(first).not.toBe(second);
        expect(second).not.toBe(third);
        expect(first).not.toEqual(second);
    });

    it('never uses mid-path currentPosition — only origin or destination', () => {
        const mid = snapshotActiveMovement(
            anim({ phase: 'moving', fromPosition: 5, toPosition: 12, currentPosition: 6 })
        )!;
        expect(getArrowPositionFromSnapshot(mid)).toBe(5);

        const done = snapshotActiveMovement(
            anim({ phase: 'done', fromPosition: 5, toPosition: 12, currentPosition: 12 })
        )!;
        expect(getArrowPositionFromSnapshot(done)).toBe(12);

        const dice = snapshotActiveMovement(anim({ phase: 'dice-rolling', fromPosition: 5 }))!;
        expect(getArrowPositionFromSnapshot(dice)).toBe(5);
    });

    it('AI bookends: origin while rolling, hide intent while moving, destination when done', () => {
        const from = 5;
        const to = 12;
        const currentPlayerSlot = 1; // next player — AI turn already advanced

        const dice = snapshotActiveMovement(
            anim({ playerSlotIndex: 0, phase: 'dice-rolling', fromPosition: from, toPosition: to })
        )!;
        expect(shouldShowTokenArrow({ turnSlot: dice.playerSlotIndex, animPhase: dice.phase })).toBe(true);
        expect(getArrowPositionFromSnapshot(dice)).toBe(from);

        const moving = snapshotActiveMovement(
            anim({
                playerSlotIndex: 0,
                phase: 'moving',
                fromPosition: from,
                toPosition: to,
                currentPosition: from + 1
            })
        )!;
        expect(shouldShowTokenArrow({ turnSlot: moving.playerSlotIndex, animPhase: moving.phase })).toBe(
            false
        );
        // Even if briefly visible, stay on origin — never from+1
        expect(getArrowPositionFromSnapshot(moving)).toBe(from);

        const done = snapshotActiveMovement(
            anim({ playerSlotIndex: 0, phase: 'done', fromPosition: from, toPosition: to })
        )!;
        expect(done.playerSlotIndex).not.toBe(currentPlayerSlot);
        expect(shouldShowTokenArrow({ turnSlot: done.playerSlotIndex, animPhase: done.phase })).toBe(true);
        expect(getArrowPositionFromSnapshot(done)).toBe(to);
    });
});

describe('getAnimPhaseForSlot', () => {
    it('prefers playing phase over queued/done', () => {
        expect(
            getAnimPhaseForSlot(
                [anim({ playerSlotIndex: 1, phase: 'done' }), anim({ playerSlotIndex: 1, phase: 'moving' })],
                1
            )
        ).toBe('moving');
    });
});
