import { describe, expect, it } from 'vitest';
import { isConnectionError } from './networkUtils';

describe('isConnectionError', () => {
    it('detects AbortError', () => {
        expect(isConnectionError(new DOMException('aborted', 'AbortError'))).toBe(true);
    });

    it('detects TimeoutError from AbortSignal.timeout', () => {
        expect(
            isConnectionError(
                new DOMException('The operation was aborted due to timeout', 'TimeoutError')
            )
        ).toBe(true);
    });

    it('detects fetch failed message', () => {
        expect(isConnectionError(new TypeError('fetch failed'))).toBe(true);
    });

    it('detects ECONNREFUSED cause code', () => {
        const err = new Error('connect') as Error & { cause?: { code?: string } };
        err.cause = { code: 'ECON_ERR_SOCKET' };
        expect(isConnectionError(err)).toBe(false);
        err.cause = { code: 'ECONNREFUSED' };
        expect(isConnectionError(err)).toBe(true);
    });

    it('returns false for non-errors', () => {
        expect(isConnectionError('nope')).toBe(false);
    });
});
