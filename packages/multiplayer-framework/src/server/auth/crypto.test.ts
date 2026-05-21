import { describe, it, expect } from 'vitest';
import { isValidEmail, normalizeEmail, signValue, verifySignature } from './crypto';

describe('crypto', () => {
    it('validates emails', () => {
        expect(isValidEmail('a@b.co')).toBe(true);
        expect(isValidEmail('bad')).toBe(false);
    });

    it('normalizes email', () => {
        expect(normalizeEmail('  Alice@Example.COM ')).toBe('alice@example.com');
    });

    it('signs and verifies', async () => {
        const sig = await signValue('session-123', 'test-secret');
        expect(await verifySignature('session-123', sig, 'test-secret')).toBe(true);
        expect(await verifySignature('session-123', sig, 'wrong')).toBe(false);
    });
});
