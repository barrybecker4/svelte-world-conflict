/**
 * Host entitlement check for session worker (LLM gate)
 */

import type { AuthConfig } from '../../multiplayer-framework/dist/shared/auth/types.js';

export interface AuthKV {
    get(key: string): Promise<string | null>;
}

interface User {
    id: string;
    email: string;
    emailVerifiedAt: number | null;
}

interface Entitlement {
    status: string;
    plan?: string;
    currentPeriodEnd?: number;
}

function isEntitlementActive(user: User, entitlement: Entitlement | null, config: AuthConfig): boolean {
    const allowlist = new Set((config.entitlementAllowlistEmails ?? []).map((e) => e.toLowerCase()));
    if (allowlist.has(user.email.toLowerCase())) return true;
    if (!user.emailVerifiedAt) return false;
    if (!config.requirePaidSubscription) return true;
    if (!entitlement || entitlement.status !== 'active') return false;
    if (entitlement.plan === 'lifetime') return true;
    if (entitlement.plan === 'monthly') {
        if (entitlement.currentPeriodEnd && entitlement.currentPeriodEnd < Date.now()) return false;
        return true;
    }
    return entitlement.status === 'active';
}

export async function isHostEntitled(
    kv: AuthKV,
    hostUserId: string | undefined,
    config: AuthConfig
): Promise<boolean> {
    if (!hostUserId) return true;
    const userRaw = await kv.get(`auth:user:${hostUserId}`);
    if (!userRaw) {
        // Pages and session worker use separate local AUTH_KV stores in wrangler dev.
        // Phase 1: hosting was already gated on Pages (verified email); trust that when paid is off.
        return !config.requirePaidSubscription;
    }
    const user = JSON.parse(userRaw) as User;
    const entRaw = await kv.get(`auth:entitlement:${hostUserId}`);
    const entitlement = entRaw ? (JSON.parse(entRaw) as Entitlement) : null;
    return isEntitlementActive(user, entitlement, config);
}
