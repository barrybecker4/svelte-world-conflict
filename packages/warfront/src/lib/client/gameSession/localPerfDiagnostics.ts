import { logger } from 'multiplayer-framework/shared';
import type { LocalTickTimingSample } from 'multiplayer-framework/client';

/** Warn when a tick fires this far past its budget (event-loop stall outside apply). */
const GAP_WARN_MS = 250;
/** Warn when clone+reduce+notify itself exceeds this. */
const WORK_WARN_MS = 50;
/** Browser Long Tasks API threshold attribution. */
const LONG_TASK_WARN_MS = 100;
/** Throttle identical warn spam. */
const WARN_COOLDOWN_MS = 2_000;
/** Periodic summary interval when verbose (`localStorage.warfrontPerf = '1'`). */
const SUMMARY_MS = 30_000;

export interface LocalPerfDiagnostics {
    noteTick(sample: LocalTickTimingSample): void;
    noteCloneMs(ms: number): void;
    noteVisionMs(ms: number): void;
    stop(): void;
}

interface PerfStats {
    ticks: number;
    maxGapMs: number;
    maxWorkMs: number;
    maxCloneMs: number;
    maxVisionMs: number;
    maxFrameMs: number;
    gapWarns: number;
    workWarns: number;
    longTasks: number;
    maxLongTaskMs: number;
}

function isVerbose(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        if (window.localStorage?.getItem('warfrontPerf') === '1') return true;
    } catch {
        /* private mode */
    }
    return new URLSearchParams(window.location.search).get('perf') === '1';
}

function emptyStats(): PerfStats {
    return {
        ticks: 0,
        maxGapMs: 0,
        maxWorkMs: 0,
        maxCloneMs: 0,
        maxVisionMs: 0,
        maxFrameMs: 0,
        gapWarns: 0,
        workWarns: 0,
        longTasks: 0,
        maxLongTaskMs: 0
    };
}

/**
 * Local-mode stall diagnostics: tick gap/work samples + Long Tasks observer.
 *
 * Always logs warn-level stalls. Enable verbose 30s summaries with
 * `localStorage.warfrontPerf = '1'` or `?perf=1`.
 */
export function startLocalPerfDiagnostics(options?: {
    getLastCloneMs?: () => number;
    getLastFrameMs?: () => number;
}): LocalPerfDiagnostics {
    const verbose = isVerbose();
    let stats = emptyStats();
    let lastWarnAt = Number.NEGATIVE_INFINITY;
    let lastCloneMs = 0;
    let lastVisionMs = 0;
    let summaryTimer: ReturnType<typeof setInterval> | null = null;
    let longTaskObserver: PerformanceObserver | null = null;

    if (typeof PerformanceObserver !== 'undefined') {
        try {
            longTaskObserver = new PerformanceObserver(list => {
                for (const entry of list.getEntries()) {
                    if (entry.duration < LONG_TASK_WARN_MS) continue;
                    stats.longTasks += 1;
                    stats.maxLongTaskMs = Math.max(stats.maxLongTaskMs, entry.duration);
                    const attribution = describeLongTask(entry);
                    maybeWarn(
                        `[WarfrontPerf] longtask ${entry.duration.toFixed(0)}ms` +
                            ` (name=${entry.name || 'unknown'}${attribution})`
                    );
                }
            });
            longTaskObserver.observe({ type: 'longtask', buffered: true });
        } catch {
            // Safari / older browsers may reject longtask observation.
            longTaskObserver = null;
        }
    }

    if (verbose) {
        logger.info(
            '[WarfrontPerf] verbose local diagnostics on (localStorage.warfrontPerf=1 or ?perf=1)'
        );
        summaryTimer = setInterval(() => {
            logger.info('[WarfrontPerf] 30s summary', { ...stats });
            stats = emptyStats();
        }, SUMMARY_MS);
    }

    function maybeWarn(message: string, detail?: Record<string, number>): void {
        const now = performance.now();
        if (now - lastWarnAt < WARN_COOLDOWN_MS) return;
        lastWarnAt = now;
        if (detail) logger.warn(message, detail);
        else logger.warn(message);
    }

    return {
        noteTick(sample) {
            stats.ticks += 1;
            stats.maxGapMs = Math.max(stats.maxGapMs, sample.gapMs);
            stats.maxWorkMs = Math.max(stats.maxWorkMs, sample.workMs);

            const cloneMs = options?.getLastCloneMs?.() ?? lastCloneMs;
            const frameMs = options?.getLastFrameMs?.() ?? 0;
            stats.maxCloneMs = Math.max(stats.maxCloneMs, cloneMs);
            stats.maxVisionMs = Math.max(stats.maxVisionMs, lastVisionMs);
            stats.maxFrameMs = Math.max(stats.maxFrameMs, frameMs);

            if (sample.overdueMs >= GAP_WARN_MS) {
                stats.gapWarns += 1;
                maybeWarn('[WarfrontPerf] tick gap stall (event loop blocked outside tick apply)', {
                    gapMs: round1(sample.gapMs),
                    overdueMs: round1(sample.overdueMs),
                    workMs: round1(sample.workMs),
                    cloneMs: round1(cloneMs),
                    visionMs: round1(lastVisionMs),
                    frameMs: round1(frameMs),
                    tickMs: sample.tickMs
                });
            } else if (sample.workMs >= WORK_WARN_MS) {
                stats.workWarns += 1;
                maybeWarn('[WarfrontPerf] slow tick apply (clone/reduce/notify)', {
                    workMs: round1(sample.workMs),
                    cloneMs: round1(cloneMs),
                    visionMs: round1(lastVisionMs),
                    frameMs: round1(frameMs),
                    gapMs: round1(sample.gapMs),
                    tickMs: sample.tickMs
                });
            } else if (verbose && sample.workMs >= 16) {
                logger.debug('[WarfrontPerf] tick', {
                    workMs: round1(sample.workMs),
                    cloneMs: round1(cloneMs),
                    visionMs: round1(lastVisionMs),
                    frameMs: round1(frameMs),
                    gapMs: round1(sample.gapMs)
                });
            }
        },

        noteCloneMs(ms) {
            lastCloneMs = ms;
            stats.maxCloneMs = Math.max(stats.maxCloneMs, ms);
        },

        noteVisionMs(ms) {
            lastVisionMs = ms;
            stats.maxVisionMs = Math.max(stats.maxVisionMs, ms);
        },

        stop() {
            if (summaryTimer !== null) {
                clearInterval(summaryTimer);
                summaryTimer = null;
            }
            longTaskObserver?.disconnect();
            longTaskObserver = null;
            if (verbose && stats.ticks > 0) {
                logger.info('[WarfrontPerf] final summary', { ...stats });
            }
        }
    };
}

function describeLongTask(entry: PerformanceEntry): string {
    const attributed = entry as PerformanceEntry & {
        attribution?: Array<{ name?: string; containerType?: string; containerSrc?: string }>;
    };
    const first = attributed.attribution?.[0];
    if (!first) return '';
    const bits = [first.name, first.containerType, first.containerSrc].filter(Boolean);
    return bits.length > 0 ? `; ${bits.join(' ')}` : '';
}

function round1(n: number): number {
    return Math.round(n * 10) / 10;
}
