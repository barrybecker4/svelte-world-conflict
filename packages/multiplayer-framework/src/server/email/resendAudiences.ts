/**
 * Sync newsletter consent to Resend Audiences / Contacts.
 * Uses audience-scoped contact endpoints when RESEND_AUDIENCE_ID is set.
 */

import { logger } from '../../shared';

export type ResendAudienceSyncEnv = {
    RESEND_API_KEY?: string;
    RESEND_AUDIENCE_ID?: string;
};

export type NewsletterContact = {
    email: string;
    firstName?: string | null;
    subscribed: boolean;
};

export interface ResendAudienceClient {
    syncNewsletterContact(contact: NewsletterContact): Promise<void>;
}

class ResendAudienceApiClient implements ResendAudienceClient {
    constructor(
        private readonly apiKey: string,
        private readonly audienceId: string
    ) {}

    async syncNewsletterContact(contact: NewsletterContact): Promise<void> {
        const email = contact.email.trim().toLowerCase();
        if (!email) return;

        const createUrl = `https://api.resend.com/audiences/${encodeURIComponent(this.audienceId)}/contacts`;
        const body: Record<string, unknown> = {
            email,
            unsubscribed: !contact.subscribed
        };
        if (contact.firstName?.trim()) {
            body.first_name = contact.firstName.trim();
        }

        const createRes = await fetch(createUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        });

        if (createRes.ok) {
            return;
        }

        // Contact may already exist — update unsubscribed flag
        if (createRes.status === 409 || createRes.status === 422) {
            const updateUrl = `https://api.resend.com/audiences/${encodeURIComponent(this.audienceId)}/contacts/${encodeURIComponent(email)}`;
            const updateRes = await fetch(updateUrl, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    unsubscribed: !contact.subscribed,
                    ...(contact.firstName?.trim() ? { first_name: contact.firstName.trim() } : {})
                })
            });
            if (!updateRes.ok) {
                const text = await updateRes.text().catch(() => '');
                throw new Error(`Resend audience update failed: ${updateRes.status} ${text}`);
            }
            return;
        }

        const text = await createRes.text().catch(() => '');
        throw new Error(`Resend audience create failed: ${createRes.status} ${text}`);
    }
}

/** No-op client when audience sync is not configured (local / missing env). */
export class NoopResendAudienceClient implements ResendAudienceClient {
    async syncNewsletterContact(_contact: NewsletterContact): Promise<void> {
        // intentionally empty
    }
}

export function createResendAudienceClient(env: ResendAudienceSyncEnv): ResendAudienceClient {
    const apiKey = env.RESEND_API_KEY?.trim();
    const audienceId = env.RESEND_AUDIENCE_ID?.trim();
    if (!apiKey || !audienceId) {
        return new NoopResendAudienceClient();
    }
    return new ResendAudienceApiClient(apiKey, audienceId);
}

/** Fire-and-log sync so profile updates do not fail if Resend is briefly down. */
export async function syncNewsletterOptInBestEffort(
    client: ResendAudienceClient,
    contact: NewsletterContact
): Promise<void> {
    try {
        await client.syncNewsletterContact(contact);
    } catch (error) {
        logger.error('[Auth] Resend audience sync failed:', error);
    }
}
