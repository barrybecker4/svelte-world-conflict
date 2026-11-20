import { afterEach, describe, expect, it, vi } from 'vitest';
import { NetworkDiagnostics } from './NetworkDiagnostics';

describe('NetworkDiagnostics', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    function recordAt(diag: NetworkDiagnostics, at: number, tick: number, afterIdle = false) {
        vi.spyOn(performance, 'now').mockReturnValue(at);
        diag.recordUpdate(1, tick, afterIdle);
    }

    it('excludes pauses after host idle from dt stats', () => {
        const diag = new NetworkDiagnostics();
        recordAt(diag, 1000, 1);
        recordAt(diag, 1050, 2);
        recordAt(diag, 9950, 3, true);
        recordAt(diag, 10000, 4);

        const snap = diag.snapshot();

        expect(snap.dtMaxMs).toBe(50);
        expect(snap.sampleCount).toBe(4);
    });

    it('still reports real stalls', () => {
        const diag = new NetworkDiagnostics();
        recordAt(diag, 1000, 1);
        recordAt(diag, 9900, 2);

        expect(diag.snapshot().dtMaxMs).toBe(8900);
    });

    it('reports RTT once recorded', () => {
        const diag = new NetworkDiagnostics();
        expect(diag.snapshot().rttLatestMs).toBeNull();
        recordAt(diag, 1000, 1);
        diag.recordRtt(42);
        expect(diag.snapshot().rttLatestMs).toBe(42);
    });
});
