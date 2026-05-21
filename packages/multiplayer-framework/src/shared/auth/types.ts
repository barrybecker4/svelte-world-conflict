/**
 * Shared auth / paywall types (game-agnostic)
 */

export type PaywallPlan = 'lifetime' | 'monthly';

export type EntitlementStatus = 'active' | 'inactive' | 'past_due' | 'canceled';

export interface User {
    id: string;
    email: string;
    emailVerifiedAt: number | null;
    createdAt: number;
}

export interface Entitlement {
    status: EntitlementStatus;
    plan?: PaywallPlan;
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    currentPeriodEnd?: number;
    trialEndsAt?: number;
}

export interface AuthSessionRecord {
    userId: string;
    expiresAt: number;
}

export interface MagicLinkRecord {
    userId: string;
}

export interface AuthConfig {
    /** HttpOnly session cookie name */
    cookieName: string;
    sessionTtlSeconds: number;
    magicLinkTtlSeconds: number;
    /** Public app origin, no trailing slash (e.g. https://depths.example.com) */
    appBaseUrl: string;
    /** Game display name for magic-link emails */
    appName: string;
    /**
     * When false (Phase 1), verified email grants active entitlement.
     * When true (Phase 2), user must have paid lifetime or active subscription.
     */
    requirePaidSubscription: boolean;
    /** Comma-separated allowlist from env, or explicit list */
    entitlementAllowlistEmails?: string[];
}

export interface AuthContext {
    user: User | null;
    entitlement: Entitlement | null;
    isEntitled: boolean;
}

export interface HandlerResult {
    status: number;
    body: unknown;
    headers?: Record<string, string>;
}
