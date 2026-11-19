import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

export interface PoseSnapshot {
    tick: number;
    mallets: Record<number, { x: number; y: number }>;
    puck: { x: number; y: number; vx: number; vy: number };
}

export function stateToPoseSnapshot(state: WebHockeyState): PoseSnapshot {
    const mallets: PoseSnapshot['mallets'] = {};
    for (const [k, m] of Object.entries(state.mallets)) {
        mallets[Number(k)] = { x: m.x, y: m.y };
    }
    return {
        tick: state.tick,
        mallets,
        puck: { x: state.puck.x, y: state.puck.y, vx: state.puck.vx, vy: state.puck.vy }
    };
}

export function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

export function interpolatePoses(a: PoseSnapshot, b: PoseSnapshot, t: number): PoseSnapshot {
    const mallets: PoseSnapshot['mallets'] = {};
    for (const key of new Set([...Object.keys(a.mallets), ...Object.keys(b.mallets)])) {
        const slot = Number(key);
        const ma = a.mallets[slot];
        const mb = b.mallets[slot] ?? ma;
        if (!ma || !mb) continue;
        mallets[slot] = { x: lerp(ma.x, mb.x, t), y: lerp(ma.y, mb.y, t) };
    }
    return {
        tick: b.tick,
        mallets,
        puck: {
            x: lerp(a.puck.x, b.puck.x, t),
            y: lerp(a.puck.y, b.puck.y, t),
            vx: lerp(a.puck.vx, b.puck.vx, t),
            vy: lerp(a.puck.vy, b.puck.vy, t)
        }
    };
}

/** Apply interpolated poses onto a shallow copy of state for rendering. */
export function applyPoseToState(state: WebHockeyState, pose: PoseSnapshot): WebHockeyState {
    const mallets = { ...state.mallets };
    for (const [slotStr, p] of Object.entries(pose.mallets)) {
        const slot = Number(slotStr);
        const m = mallets[slot];
        if (m) mallets[slot] = { ...m, x: p.x, y: p.y };
    }
    return {
        ...state,
        mallets,
        puck: { ...state.puck, ...pose.puck }
    };
}
