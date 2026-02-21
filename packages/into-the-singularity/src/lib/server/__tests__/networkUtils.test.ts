import { describe, it, expect } from 'vitest';
import { isConnectionError, isTimeoutError } from '../networkUtils';

describe('isConnectionError', () => {
    it('returns true for AbortError', () => {
        expect(isConnectionError(new DOMException('aborted', 'AbortError'))).toBe(true);
    });

    it('returns true for timeout message', () => {
        expect(isConnectionError(new Error('aborted due to timeout'))).toBe(true);
        expect(isConnectionError(new Error('The operation was aborted'))).toBe(true);
    });

    it('returns true for fetch failed', () => {
        expect(isConnectionError(new Error('fetch failed'))).toBe(true);
    });

    it('returns true for ECONNREFUSED', () => {
        expect(isConnectionError(new Error('ECONNREFUSED'))).toBe(true);
    });

    it('returns true for ENOTFOUND', () => {
        expect(isConnectionError(new Error('getaddrinfo ENOTFOUND'))).toBe(true);
    });

    it('returns true for Cannot connect to worker', () => {
        expect(isConnectionError(new Error('Cannot connect to worker'))).toBe(true);
    });

    it('returns false for generic Error', () => {
        expect(isConnectionError(new Error('something else'))).toBe(false);
    });

    it('returns false for null/undefined', () => {
        expect(isConnectionError(null)).toBe(false);
        expect(isConnectionError(undefined)).toBe(false);
    });
});

describe('isTimeoutError', () => {
    it('returns true for aborted due to timeout', () => {
        expect(isTimeoutError(new Error('aborted due to timeout'))).toBe(true);
    });

    it('returns true for connection timeout', () => {
        expect(isTimeoutError(new Error('connection timeout'))).toBe(true);
    });

    it('returns false for generic Error', () => {
        expect(isTimeoutError(new Error('not a timeout'))).toBe(false);
    });

    it('returns false for null/undefined', () => {
        expect(isTimeoutError(null)).toBe(false);
        expect(isTimeoutError(undefined)).toBe(false);
    });
});
