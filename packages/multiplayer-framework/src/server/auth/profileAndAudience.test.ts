import { describe, expect, it, vi } from 'vitest';
import { createResendAudienceClient, NoopResendAudienceClient } from '../email/resendAudiences';
import { normalizeUserRecord } from './AuthStorage';

describe('normalizeUserRecord', () => {
    it('fills missing profile fields for legacy users', () => {
        const legacy = {
            id: 'u1',
            email: 'a@b.com',
            emailVerifiedAt: 1,
            createdAt: 2
        };
        expect(normalizeUserRecord(legacy as never)).toEqual({
            id: 'u1',
            email: 'a@b.com',
            emailVerifiedAt: 1,
            createdAt: 2,
            displayName: null,
            newsletterOptInAt: null,
            newsletterOptInSource: null
        });
    });
});

describe('createResendAudienceClient', () => {
    it('returns noop when env is incomplete', () => {
        expect(createResendAudienceClient({})).toBeInstanceOf(NoopResendAudienceClient);
        expect(createResendAudienceClient({ RESEND_API_KEY: 're_x' })).toBeInstanceOf(
            NoopResendAudienceClient
        );
    });

    it('POSTs a contact when audience is configured', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        const client = createResendAudienceClient({
            RESEND_API_KEY: 're_test',
            RESEND_AUDIENCE_ID: 'aud_123'
        });
        await client.syncNewsletterContact({
            email: 'Ada@Example.com',
            firstName: 'Ada',
            subscribed: true
        });

        expect(fetchMock).toHaveBeenCalledOnce();
        const [url, init] = fetchMock.mock.calls[0]!;
        expect(url).toBe('https://api.resend.com/audiences/aud_123/contacts');
        expect(init.method).toBe('POST');
        const body = JSON.parse(init.body as string);
        expect(body).toEqual({
            email: 'ada@example.com',
            unsubscribed: false,
            first_name: 'Ada'
        });

        vi.unstubAllGlobals();
    });
});
