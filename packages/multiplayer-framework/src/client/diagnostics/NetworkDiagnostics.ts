/**
 * Client-side network diagnostics for tick-room games.
 *
 * Tracks per-update timing, snapshot interpolation state, and round-trip time.
 * Use snapshot() / dumpJson() to get a report.
 *
 * Key fields per event:
 *   dt       – wall-clock ms between consecutive server state updates as seen
 *              by THIS client. Ideal ≈ one server tick. Bursting after a gap
 *              shows as many small dt values preceded by one large dt.
 *   t        – the lerp progress [0,1] that was active in the render loop when
 *              the update arrived. t≈1 is ideal (update lands right as the
 *              previous lerp window closes). t≈0 means the update arrived just
 *              after the previous one (burst). Low t at arrival → the display
 *              snaps back to snapshotA before re-lerping, producing the "lurch".
 */

const MAX_EVENTS = 300;
const MAX_RTTS = 60;

export interface UpdateRecord {
    /** performance.now() at receipt */
    at: number;
    /** ms since previous update (0 for first) */
    dt: number;
    /** lerp t [0,1] that was active in the render loop at the moment of receipt */
    t: number;
    /** server game tick number embedded in the state */
    tick: number;
    /** Host was idle (quiescent) before this update, so `dt` is an expected pause, not a stall. */
    afterIdle?: boolean;
}

export interface DiagSnapshot {
    sampleCount: number;

    /** Update interval distribution (ms) */
    dtAvgMs: number;
    dtMinMs: number;
    dtMaxMs: number;
    dtStddevMs: number;
    /** Fraction of updates where dt > 75ms (≈1.5× a 50ms tick), indicating bursting or stall */
    dtLargeFraction: number;

    /**
     * Lerp-t distribution at update arrival.
     * Low t (<0.5) at arrival = update landed early in the lerp window,
     * which produces the snap-back lurch.
     */
    tAvg: number;
    tBelowHalfFraction: number;

    /** Round-trip time (ms) */
    rttLatestMs: number | null;
    rttAvgMs: number | null;
    rttMinMs: number | null;
    rttMaxMs: number | null;

    /** Full event log for offline analysis */
    events: UpdateRecord[];
}

export class NetworkDiagnostics {
    private events: UpdateRecord[] = [];
    private rtts: number[] = [];
    private lastAt = 0;

    /**
     * @param afterIdle - pass true when the previous state was quiescent (the host skips ticks
     *   while nothing can change), so the resulting gap is excluded from dt stats.
     */
    recordUpdate(t: number, tick: number, afterIdle = false): void {
        const now = performance.now();
        const dt = this.lastAt === 0 ? 0 : now - this.lastAt;
        this.lastAt = now;
        this.events.push(afterIdle ? { at: now, dt, t, tick, afterIdle } : { at: now, dt, t, tick });
        if (this.events.length > MAX_EVENTS) this.events.shift();
    }

    recordRtt(rttMs: number): void {
        this.rtts.push(rttMs);
        if (this.rtts.length > MAX_RTTS) this.rtts.shift();
    }

    lastEvent(): UpdateRecord | null {
        return this.events.length > 0 ? this.events[this.events.length - 1] : null;
    }

    reset(): void {
        this.events = [];
        this.rtts = [];
        this.lastAt = 0;
    }

    snapshot(): DiagSnapshot {
        const n = this.events.length;
        if (n === 0) {
            return {
                sampleCount: 0,
                dtAvgMs: 0,
                dtMinMs: 0,
                dtMaxMs: 0,
                dtStddevMs: 0,
                dtLargeFraction: 0,
                tAvg: 0,
                tBelowHalfFraction: 0,
                rttLatestMs: null,
                rttAvgMs: null,
                rttMinMs: null,
                rttMaxMs: null,
                events: []
            };
        }

        // dt stats — skip first event (dt=0 sentinel) and expected pauses after host idle
        const dts = this.events
            .slice(1)
            .filter(e => !e.afterIdle)
            .map(e => e.dt);
        const dtAvgMs = dts.length ? avg(dts) : 0;
        const dtMinMs = dts.length ? Math.min(...dts) : 0;
        const dtMaxMs = dts.length ? Math.max(...dts) : 0;
        const dtStddevMs = dts.length ? stddev(dts, dtAvgMs) : 0;
        const dtLargeFraction = dts.length ? dts.filter(d => d > 75).length / dts.length : 0;

        // Lerp-t
        const ts = this.events.map(e => e.t);
        const tAvg = avg(ts);
        const tBelowHalfFraction = ts.filter(t => t < 0.5).length / n;

        // RTT
        const rttLatestMs = this.rtts.length ? this.rtts[this.rtts.length - 1] : null;
        const rttAvgMs = this.rtts.length ? avg(this.rtts) : null;
        const rttMinMs = this.rtts.length ? Math.min(...this.rtts) : null;
        const rttMaxMs = this.rtts.length ? Math.max(...this.rtts) : null;

        return {
            sampleCount: n,
            dtAvgMs,
            dtMinMs,
            dtMaxMs,
            dtStddevMs,
            dtLargeFraction,
            tAvg,
            tBelowHalfFraction,
            rttLatestMs,
            rttAvgMs,
            rttMinMs,
            rttMaxMs,
            events: [...this.events]
        };
    }

    dumpJson(): string {
        return JSON.stringify(this.snapshot(), null, 2);
    }
}

function avg(arr: number[]): number {
    return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stddev(arr: number[], mean: number): number {
    return Math.sqrt(arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length);
}
