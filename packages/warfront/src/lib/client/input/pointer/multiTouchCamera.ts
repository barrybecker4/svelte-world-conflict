/** Shared thresholds with lasso / long-press cancel. */
export const TOUCH_SLOP_PX = 5;
/** Max duration for a two-finger tap (vs pan). */
export const TWO_FINGER_TAP_MS = 280;

export interface TouchPoint {
    id: number;
    x: number;
    y: number;
}

export interface MultiTouchSample {
    midX: number;
    midY: number;
    distance: number;
}

export function midpointAndDistance(a: TouchPoint, b: TouchPoint): MultiTouchSample {
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    return { midX, midY, distance };
}

export interface MultiTouchSession {
    /** Active pointers by id (client coords). */
    pointers: Map<number, TouchPoint>;
    /** True once two or more fingers have been down in this gesture. */
    multiActive: boolean;
    /** Midpoint / distance when the second finger joined (or last applied frame). */
    lastSample: MultiTouchSample | null;
    /** Client position of the first finger when the gesture began. */
    startMid: { x: number; y: number } | null;
    startedAt: number;
    /** Cumulative travel of the midpoint while multi-touch is active. */
    travelPx: number;
    /** Camera was adjusted (pan or pinch) during this multi gesture. */
    didCamera: boolean;
}

export function createMultiTouchSession(): MultiTouchSession {
    return {
        pointers: new Map(),
        multiActive: false,
        lastSample: null,
        startMid: null,
        startedAt: 0,
        travelPx: 0,
        didCamera: false
    };
}

export function touchCount(session: MultiTouchSession): number {
    return session.pointers.size;
}

/** Two distinct touch points currently tracked, or null. */
export function primaryPair(session: MultiTouchSession): [TouchPoint, TouchPoint] | null {
    if (session.pointers.size < 2) return null;
    const pts = [...session.pointers.values()];
    return [pts[0]!, pts[1]!];
}

export type MultiTouchMoveResult =
    | { kind: 'idle' }
    | { kind: 'panZoom'; panDx: number; panDy: number; zoomFactor: number; screenX: number; screenY: number };

/**
 * Update session with a moved pointer. When two touches are active, returns pan (screen px)
 * and zoom factor relative to the previous sample.
 */
export function applyMultiTouchMove(
    session: MultiTouchSession,
    id: number,
    x: number,
    y: number
): MultiTouchMoveResult {
    const existing = session.pointers.get(id);
    if (!existing) return { kind: 'idle' };
    existing.x = x;
    existing.y = y;

    const pair = primaryPair(session);
    if (!pair || !session.lastSample) return { kind: 'idle' };

    const sample = midpointAndDistance(pair[0], pair[1]);
    const panDx = sample.midX - session.lastSample.midX;
    const panDy = sample.midY - session.lastSample.midY;
    session.travelPx += Math.hypot(panDx, panDy);

    let zoomFactor = 1;
    if (session.lastSample.distance > 1 && sample.distance > 1) {
        zoomFactor = sample.distance / session.lastSample.distance;
    }

    session.lastSample = sample;
    if (Math.abs(panDx) > 0.01 || Math.abs(panDy) > 0.01 || Math.abs(zoomFactor - 1) > 0.001) {
        session.didCamera = true;
    }

    return {
        kind: 'panZoom',
        panDx,
        panDy,
        zoomFactor,
        screenX: sample.midX,
        screenY: sample.midY
    };
}

/** Call when a pointer goes down. Returns whether one-finger work should abort. */
export function applyMultiTouchDown(
    session: MultiTouchSession,
    id: number,
    x: number,
    y: number,
    now: number
): { abortOneFinger: boolean } {
    session.pointers.set(id, { id, x, y });
    if (session.pointers.size === 1) {
        session.startedAt = now;
        session.multiActive = false;
        session.lastSample = null;
        session.startMid = { x, y };
        session.travelPx = 0;
        session.didCamera = false;
        return { abortOneFinger: false };
    }

    const pair = primaryPair(session);
    if (!pair) return { abortOneFinger: false };

    const wasSingle = !session.multiActive;
    session.multiActive = true;
    session.lastSample = midpointAndDistance(pair[0], pair[1]);
    session.startMid = { x: session.lastSample.midX, y: session.lastSample.midY };
    if (wasSingle) {
        session.startedAt = now;
        session.travelPx = 0;
        session.didCamera = false;
    }
    return { abortOneFinger: wasSingle };
}

export type MultiTouchUpResult =
    | { kind: 'continue' }
    | { kind: 'twoFingerTap' }
    | { kind: 'ended' };

/**
 * Remove a pointer. When the last finger of a multi gesture lifts, may report a two-finger tap.
 */
export function applyMultiTouchUp(
    session: MultiTouchSession,
    id: number,
    now: number
): MultiTouchUpResult {
    if (!session.pointers.has(id)) return { kind: 'ended' };
    session.pointers.delete(id);

    if (session.pointers.size > 0) {
        const pair = primaryPair(session);
        session.lastSample = pair ? midpointAndDistance(pair[0], pair[1]) : null;
        return { kind: 'continue' };
    }

    const wasMulti = session.multiActive;
    const elapsed = now - session.startedAt;
    const isTap =
        wasMulti &&
        !session.didCamera &&
        session.travelPx <= TOUCH_SLOP_PX &&
        elapsed <= TWO_FINGER_TAP_MS;

    session.multiActive = false;
    session.lastSample = null;
    session.startMid = null;

    if (isTap) return { kind: 'twoFingerTap' };
    return { kind: 'ended' };
}

export function clearMultiTouch(session: MultiTouchSession): void {
    session.pointers.clear();
    session.multiActive = false;
    session.lastSample = null;
    session.startMid = null;
    session.travelPx = 0;
    session.didCamera = false;
    session.startedAt = 0;
}
