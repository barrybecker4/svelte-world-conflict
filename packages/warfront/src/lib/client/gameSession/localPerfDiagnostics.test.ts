import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from 'multiplayer-framework/shared';
import { startLocalPerfDiagnostics } from './localPerfDiagnostics';

describe('startLocalPerfDiagnostics', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        try {
            window.localStorage?.removeItem('warfrontPerf');
        } catch {
            /* ignore */
        }
    });

    it('warns on overdue tick gaps', () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
        const perf = startLocalPerfDiagnostics({ getLastCloneMs: () => 12 });

        perf.noteTick({ gapMs: 1200, workMs: 8, overdueMs: 1100, tickMs: 100 });

        expect(warn).toHaveBeenCalled();
        const joined = warn.mock.calls.map(c => c.map(String).join(' ')).join('\n');
        expect(joined).toContain('tick gap stall');
        perf.stop();
    });

    it('warns on slow tick apply', () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
        const perf = startLocalPerfDiagnostics({ getLastCloneMs: () => 40 });

        perf.noteTick({ gapMs: 110, workMs: 80, overdueMs: 10, tickMs: 100 });

        expect(warn).toHaveBeenCalled();
        const joined = warn.mock.calls.map(c => c.map(String).join(' ')).join('\n');
        expect(joined).toContain('slow tick apply');
        perf.stop();
    });
});
