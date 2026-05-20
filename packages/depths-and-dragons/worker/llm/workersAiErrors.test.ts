import { describe, it, expect } from 'vitest';
import {
    WORKERS_AI_AUTH_EXPIRED_MESSAGE,
    isWorkersAiAuthExpired,
    rethrowWorkersAiError
} from './workersAiErrors';

describe('workersAiErrors', () => {
    it('detects wrangler remote binding auth expiry by message', () => {
        expect(isWorkersAiAuthExpired(new Error('error code: 1031'))).toBe(true);
        expect(isWorkersAiAuthExpired('Error code: 1031')).toBe(true);
    });

    it('detects auth expiry by numeric code field', () => {
        expect(isWorkersAiAuthExpired({ code: 1031, message: 'Forbidden' })).toBe(true);
    });

    it('ignores unrelated errors', () => {
        expect(isWorkersAiAuthExpired(new Error('timeout'))).toBe(false);
        expect(isWorkersAiAuthExpired({ code: 429 })).toBe(false);
    });

    it('rethrows with a local-dev recovery hint', () => {
        expect(() => rethrowWorkersAiError(new Error('error code: 1031'))).toThrow(
            WORKERS_AI_AUTH_EXPIRED_MESSAGE
        );
    });

    it('preserves other error messages', () => {
        expect(() => rethrowWorkersAiError(new Error('model not found'))).toThrow('model not found');
    });
});
