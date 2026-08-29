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
    /** Public name for lobbies; never the email. Null until the player sets one. */
    displayName: string | null;
    /** Epoch ms when marketing consent was granted; null when opted out / never opted in. */
    newsletterOptInAt: number | null;
    /** Where newsletter consent was recorded (e.g. account-platform, catalog). */
    newsletterOptInSource?: string | null;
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
    /**
     * Cookie Domain attribute for cross-subdomain SSO (e.g. `.barrybecker4.org`).
     * Omit / empty for host-only cookies (local wrangler ports).
     */
    cookieDomain?: string;
    /**
     * Prior per-game cookie names to accept during SSO migration (e.g. `dnd_auth_session`).
     * New sessions are always written to `cookieName`.
     */
    legacyCookieNames?: string[];
}

export interface AuthContext {
    user: User | null;
    entitlement: Entitlement | null;
    isEntitled: boolean;
}

export type PlatformPlayEvent = 'started' | 'completed';

/** Per-user play counters in AUTH_KV (not daily admin stats). */
export interface PlatformGameActivityCounts {
    started: number;
    completed: number;
}

export interface PlatformActivity {
    gamesStarted: number;
    gamesCompleted: number;
    byGame: Record<string, PlatformGameActivityCounts>;
    lastPlayedAt: number | null;
    updatedAt: number;
}

export interface HandlerResult {
    status: number;
    body: unknown;
    headers?: Record<string, string>;
    /** Additional Set-Cookie values (use with appendSetCookieHeaders). */
    setCookies?: string[];
}

