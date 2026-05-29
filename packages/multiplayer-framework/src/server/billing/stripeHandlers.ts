/**
 * Stripe Checkout and webhook handlers (framework-agnostic)
 */

import { getEnv } from '../envLoader';
import { logger } from '../../shared';
import type { AuthConfig, HandlerResult, PaywallPlan } from '../../shared/auth/types';
import type { AuthKV } from '../auth/AuthStorage';
import { AuthStorage } from '../auth/AuthStorage';
import { requireAuthUser } from '../auth/sessionHandler';
import { type AuthPlatform, getAuthKv } from '../auth/authPlatform';

async function stripeRequest(
    secretKey: string,
    path: string,
    body: Record<string, string>
): Promise<Response> {
    const params = new URLSearchParams(body);
    return fetch(`https://api.stripe.com/v1${path}`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
    });
}

export async function handleCheckout(
    request: Request,
    platform: AuthPlatform | undefined,
    config: AuthConfig
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    const env = await getEnv(platform?.env);
    const secretKey = env.STRIPE_SECRET_KEY as string | undefined;
    if (!secretKey) {
        return { status: 503, body: { error: 'Stripe not configured' } };
    }

    const auth = await requireAuthUser(request, kv, config, env);
    if (!auth) {
        return { status: 401, body: { error: 'Sign in required' } };
    }

    try {
        const body = (await request.json()) as { plan?: PaywallPlan };
        const plan = body.plan;
        if (plan !== 'lifetime' && plan !== 'monthly') {
            return { status: 400, body: { error: 'plan must be lifetime or monthly' } };
        }

        const priceId =
            plan === 'lifetime'
                ? (env.STRIPE_PRICE_LIFETIME as string)
                : (env.STRIPE_PRICE_MONTHLY as string);
        if (!priceId) {
            return { status: 503, body: { error: `Stripe price not configured for ${plan}` } };
        }

        const storage = new AuthStorage(kv);
        let customerId = auth.entitlement?.stripeCustomerId;
        if (!customerId) {
            const custRes = await stripeRequest(secretKey, '/customers', {
                email: auth.user.email,
                'metadata[userId]': auth.user.id
            });
            if (!custRes.ok) {
                const err = await custRes.text();
                logger.error('[Stripe] create customer failed:', err);
                return { status: 502, body: { error: 'Failed to create Stripe customer' } };
            }
            const customer = (await custRes.json()) as { id: string };
            customerId = customer.id;
            const ent = auth.entitlement ?? { status: 'inactive' as const };
            await storage.saveEntitlement(auth.user.id, { ...ent, stripeCustomerId: customerId });
        }

        const mode = plan === 'lifetime' ? 'payment' : 'subscription';
        const sessionBody: Record<string, string> = {
            customer: customerId,
            mode,
            'line_items[0][price]': priceId,
            'line_items[0][quantity]': '1',
            client_reference_id: auth.user.id,
            success_url: `${config.appBaseUrl}/account?checkout=success`,
            cancel_url: `${config.appBaseUrl}/account?checkout=canceled`,
            'metadata[plan]': plan,
            'metadata[userId]': auth.user.id
        };

        const sessionRes = await stripeRequest(secretKey, '/checkout/sessions', sessionBody);
        if (!sessionRes.ok) {
            const err = await sessionRes.text();
            logger.error('[Stripe] checkout session failed:', err);
            return { status: 502, body: { error: 'Failed to create checkout session' } };
        }

        const session = (await sessionRes.json()) as { url?: string; id: string };
        return { status: 200, body: { url: session.url, sessionId: session.id } };
    } catch (error) {
        logger.error('[Stripe] checkout error:', error);
        return {
            status: 500,
            body: { error: error instanceof Error ? error.message : 'Checkout failed' }
        };
    }
}

async function verifyStripeSignature(
    payload: string,
    signatureHeader: string | null,
    secret: string
): Promise<boolean> {
    if (!signatureHeader) return false;
    const parts = Object.fromEntries(
        signatureHeader.split(',').map((p) => {
            const [k, v] = p.split('=');
            return [k, v];
        })
    );
    const timestamp = parts.t;
    const v1 = parts.v1;
    if (!timestamp || !v1) return false;

    const timestampSec = parseInt(timestamp, 10);
    if (!Number.isFinite(timestampSec)) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestampSec) > 300) return false;

    const signedPayload = `${timestamp}.${payload}`;
    const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedPayload));
    const expected = Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');

    if (expected.length !== v1.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
        diff |= expected.charCodeAt(i) ^ v1.charCodeAt(i);
    }
    return diff === 0;
}

export async function handleStripeWebhook(
    request: Request,
    platform: AuthPlatform | undefined
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    const env = await getEnv(platform?.env);
    const webhookSecret = env.STRIPE_WEBHOOK_SECRET as string | undefined;
    if (!webhookSecret) {
        return { status: 503, body: { error: 'Stripe webhook not configured' } };
    }

    const payload = await request.text();
    const sigHeader = request.headers.get('Stripe-Signature');
    const valid = await verifyStripeSignature(payload, sigHeader, webhookSecret);
    if (!valid) {
        return { status: 400, body: { error: 'Invalid signature' } };
    }

    const event = JSON.parse(payload) as {
        id: string;
        type: string;
        data: { object: Record<string, unknown> };
    };

    const storage = new AuthStorage(kv);
    if (await storage.isStripeEventProcessed(event.id)) {
        return { status: 200, body: { received: true, duplicate: true } };
    }

    try {
        await processStripeEvent(storage, event);
        await storage.markStripeEventProcessed(event.id);
        return { status: 200, body: { received: true } };
    } catch (error) {
        logger.error('[Stripe] webhook processing failed:', error);
        return { status: 500, body: { error: 'Webhook processing failed' } };
    }
}

async function processStripeEvent(
    storage: AuthStorage,
    event: { type: string; data: { object: Record<string, unknown> } }
): Promise<void> {
    const obj = event.data.object;

    if (event.type === 'checkout.session.completed') {
        const userId =
            (obj.client_reference_id as string) ||
            ((obj.metadata as Record<string, string> | undefined)?.userId ?? '');
        const plan = (obj.metadata as Record<string, string> | undefined)?.plan as PaywallPlan | undefined;
        const customerId = obj.customer as string | undefined;
        const subscriptionId = obj.subscription as string | undefined;
        if (!userId) return;

        const entitlement = (await storage.getEntitlement(userId)) ?? { status: 'inactive' as const };
        await storage.saveEntitlement(userId, {
            ...entitlement,
            status: 'active',
            plan: plan === 'monthly' ? 'monthly' : 'lifetime',
            stripeCustomerId: customerId ?? entitlement.stripeCustomerId,
            stripeSubscriptionId: subscriptionId ?? entitlement.stripeSubscriptionId
        });
        return;
    }

    if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
        const subscriptionId = obj.id as string;
        const status = obj.status as string;
        const customerId = obj.customer as string;
        const periodEnd = (obj.current_period_end as number) * 1000;
        const userId = (obj.metadata as Record<string, string> | undefined)?.userId;

        if (userId) {
            const entitlement = (await storage.getEntitlement(userId)) ?? { status: 'inactive' as const };
            const active = status === 'active' || status === 'trialing';
            await storage.saveEntitlement(userId, {
                ...entitlement,
                status: active ? 'active' : status === 'past_due' ? 'past_due' : 'canceled',
                plan: 'monthly',
                stripeCustomerId: customerId,
                stripeSubscriptionId: subscriptionId,
                currentPeriodEnd: periodEnd
            });
        }
        return;
    }

    if (event.type === 'invoice.payment_failed') {
        const subscriptionId = obj.subscription as string | undefined;
        if (!subscriptionId) return;
        // Best-effort: scan not feasible without index; metadata on subscription preferred
        logger.warn('[Stripe] invoice.payment_failed for subscription', subscriptionId);
    }
}

export async function handleBillingPortal(
    request: Request,
    platform: AuthPlatform | undefined,
    config: AuthConfig
): Promise<HandlerResult> {
    const kv = getAuthKv(platform);
    if (!kv) {
        return { status: 503, body: { error: 'Auth storage not configured' } };
    }

    const env = await getEnv(platform?.env);
    const secretKey = env.STRIPE_SECRET_KEY as string | undefined;
    if (!secretKey) {
        return { status: 503, body: { error: 'Stripe not configured' } };
    }

    const auth = await requireAuthUser(request, kv, config, env);
    if (!auth?.entitlement?.stripeCustomerId) {
        return { status: 400, body: { error: 'No billing account' } };
    }

    const res = await stripeRequest(secretKey, '/billing_portal/sessions', {
        customer: auth.entitlement.stripeCustomerId,
        return_url: `${config.appBaseUrl}/account`
    });

    if (!res.ok) {
        const err = await res.text();
        logger.error('[Stripe] portal failed:', err);
        return { status: 502, body: { error: 'Failed to open billing portal' } };
    }

    const session = (await res.json()) as { url: string };
    return { status: 200, body: { url: session.url } };
}
