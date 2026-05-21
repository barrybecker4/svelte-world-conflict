/**
 * Entitlement checks for host paywall
 */

import type { AuthConfig, Entitlement, User } from '../../shared/auth/types';
import type { AuthKV } from './AuthStorage';
import { AuthStorage } from './AuthStorage';

export function parseAllowlistEmails(config: AuthConfig): Set<string> {
    const list = config.entitlementAllowlistEmails ?? [];
    return new Set(list.map((e) => e.trim().toLowerCase()).filter(Boolean));
}

export function isEmailAllowlisted(email: string, config: AuthConfig): boolean {
    const allowlist = parseAllowlistEmails(config);
    return allowlist.has(email.trim().toLowerCase());
}

/**
 * Whether the user has an active entitlement for hosting / LLM use.
 */
export function isEntitlementActive(
    user: User | null,
    entitlement: Entitlement | null,
    config: AuthConfig
): boolean {
    if (!user) return false;

    if (!user.emailVerifiedAt) {
        return false;
    }

    if (isEmailAllowlisted(user.email, config)) {
        return true;
    }

    if (!config.requirePaidSubscription) {
        return true;
    }

    if (!entitlement) {
        return false;
    }

    if (entitlement.status === 'active') {
        if (entitlement.plan === 'lifetime') {
            return true;
        }
        if (entitlement.plan === 'monthly') {
            if (entitlement.currentPeriodEnd && entitlement.currentPeriodEnd < Date.now()) {
                return false;
            }
            return true;
        }
        return true;
    }

    return false;
}

export async function getEntitlementForUser(kv: AuthKV, userId: string): Promise<Entitlement | null> {
    const storage = new AuthStorage(kv);
    return storage.getEntitlement(userId);
}

export async function requireActiveEntitlement(
    kv: AuthKV,
    userId: string | undefined | null,
    config: AuthConfig
): Promise<{ ok: true; user: User; entitlement: Entitlement | null } | { ok: false; message: string }> {
    if (!userId) {
        return { ok: false, message: 'Host account required' };
    }
    const storage = new AuthStorage(kv);
    const user = await storage.getUser(userId);
    if (!user) {
        return { ok: false, message: 'Host account not found' };
    }
    const entitlement = await storage.getEntitlement(userId);
    if (!isEntitlementActive(user, entitlement, config)) {
        return { ok: false, message: 'Host subscription required' };
    }
    return { ok: true, user, entitlement };
}
