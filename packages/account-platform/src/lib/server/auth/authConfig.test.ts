import { describe, expect, it } from 'vitest';
import { toClientUser } from './authConfig';

describe('toClientUser', () => {
    it('maps null', () => {
        expect(toClientUser(null)).toBeNull();
    });

    it('maps profile fields', () => {
        expect(
            toClientUser({
                id: 'u1',
                email: 'a@b.com',
                emailVerifiedAt: 1,
                createdAt: 2,
                displayName: 'Ada',
                newsletterOptInAt: 3
            })
        ).toEqual({
            id: 'u1',
            email: 'a@b.com',
            emailVerified: true,
            displayName: 'Ada',
            newsletterOptIn: true
        });
    });
});
