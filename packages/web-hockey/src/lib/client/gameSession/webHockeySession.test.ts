import { describe, expect, it } from 'vitest';
import {
    SPECULATIVE_PUCK,
    reconcileSpeculativePuck,
    type SpeculativePuckPose
} from './webHockeySession';

const midSpec: SpeculativePuckPose = { x: 0, y: 0, vx: 100, vy: 0 };
const midAuth: SpeculativePuckPose = { x: 25, y: 0, vx: 90, vy: 0 };

describe('reconcileSpeculativePuck', () => {
    it('keeps overlay briefly while auth is in the mid band', () => {
        const kept = reconcileSpeculativePuck(
            midSpec,
            midAuth,
            'playing',
            0,
            SPECULATIVE_PUCK.TTL_MS - 1
        );
        expect(kept).toEqual(midSpec);
    });

    it('clears when auth soft-traps near the speculative pose (converge)', () => {
        // Bug repro: auth puck sits next to AI with similar low velocity — old
        // diverge-only reconcile never cleared, so one client drew a frozen puck.
        const speculative: SpeculativePuckPose = { x: 200, y: 200, vx: 15, vy: -8 };
        const auth: SpeculativePuckPose = { x: 206, y: 203, vx: 12, vy: -5 };
        const cleared = reconcileSpeculativePuck(speculative, auth, 'playing', 0, 50);
        expect(cleared).toBeNull();
    });

    it('clears after TTL even if still in the mid band', () => {
        const cleared = reconcileSpeculativePuck(
            midSpec,
            midAuth,
            'playing',
            0,
            SPECULATIVE_PUCK.TTL_MS
        );
        expect(cleared).toBeNull();
    });

    it('clears on divergence', () => {
        const speculative: SpeculativePuckPose = { x: 0, y: 0, vx: 0, vy: 0 };
        const auth: SpeculativePuckPose = { x: 50, y: 0, vx: 0, vy: 0 };
        expect(reconcileSpeculativePuck(speculative, auth, 'playing', 0, 10)).toBeNull();
    });

    it('clears when phase leaves playing', () => {
        expect(reconcileSpeculativePuck(midSpec, midAuth, 'faceoff', 0, 10)).toBeNull();
    });
});
