/**
 * KV-backed auth storage (auth:* key prefix)
 */

import type {
    AuthSessionRecord,
    Entitlement,
    MagicLinkRecord,
    PlatformActivity,
    PlatformPlayEvent,
    User
} from '../../shared';
import { normalizeEmail, randomToken, sha256Hex } from './crypto';

export interface AuthKV {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
    delete(key: string): Promise<void>;
}

function userKey(userId: string): string {
    return `auth:user:${userId}`;
}

function emailKey(email: string): string {
    return `auth:email:${email}`;
}

function sessionKey(sessionId: string): string {
    return `auth:session:${sessionId}`;
}

function magicKey(tokenHash: string): string {
    return `auth:magic:${tokenHash}`;
}

function handoffKey(tokenHash: string): string {
    return `auth:handoff:${tokenHash}`;
}

function entitlementKey(userId: string): string {
    return `auth:entitlement:${userId}`;
}

function stripeEventKey(eventId: string): string {
    return `auth:stripe_event:${eventId}`;
}

function rateLimitKey(scope: string, id: string): string {
    return `auth:ratelimit:${scope}:${id}`;
}

function activityKey(userId: string): string {
    return `auth:activity:${userId}`;
}

export function emptyPlatformActivity(now = Date.now()): PlatformActivity {
    return {
        gamesStarted: 0,
        gamesCompleted: 0,
        byGame: {},
        lastPlayedAt: null,
        updatedAt: now
    };
}

export function normalizePlatformActivity(raw: Partial<PlatformActivity> | null | undefined): PlatformActivity {
    const base = emptyPlatformActivity(raw?.updatedAt ?? Date.now());
    if (!raw) return base;
    return {
        gamesStarted: raw.gamesStarted ?? 0,
        gamesCompleted: raw.gamesCompleted ?? 0,
        byGame: raw.byGame ?? {},
        lastPlayedAt: raw.lastPlayedAt ?? null,
        updatedAt: raw.updatedAt ?? Date.now()
    };
}

/** Normalize legacy KV records that predate displayName / newsletter fields. */
export function normalizeUserRecord(raw: User): User {
    return {
        id: raw.id,
        email: raw.email,
        emailVerifiedAt: raw.emailVerifiedAt ?? null,
        createdAt: raw.createdAt,
        displayName: raw.displayName ?? null,
        newsletterOptInAt: raw.newsletterOptInAt ?? null,
        newsletterOptInSource: raw.newsletterOptInSource ?? null
    };
}

export class AuthStorage {
    constructor(private readonly kv: AuthKV) {}

    async getUser(userId: string): Promise<User | null> {
        const raw = await this.kv.get(userKey(userId));
        if (!raw) return null;
        return normalizeUserRecord(JSON.parse(raw) as User);
    }

    async getUserIdByEmail(normalizedEmail: string): Promise<string | null> {
        return this.kv.get(emailKey(normalizedEmail));
    }

    async saveUser(user: User): Promise<void> {
        const normalized = normalizeUserRecord(user);
        await this.kv.put(userKey(normalized.id), JSON.stringify(normalized));
        await this.kv.put(emailKey(normalizeEmail(normalized.email)), normalized.id);
    }

    async findOrCreateUserByEmail(email: string): Promise<User> {
        const normalized = normalizeEmail(email);
        const existingId = await this.getUserIdByEmail(normalized);
        if (existingId) {
            const user = await this.getUser(existingId);
            if (user) return user;
        }
        const user: User = {
            id: crypto.randomUUID(),
            email: normalized,
            emailVerifiedAt: null,
            createdAt: Date.now(),
            displayName: null,
            newsletterOptInAt: null,
            newsletterOptInSource: null
        };
        await this.saveUser(user);
        return user;
    }

    async markEmailVerified(userId: string): Promise<User | null> {
        const user = await this.getUser(userId);
        if (!user) return null;
        if (user.emailVerifiedAt) return user;
        const updated: User = { ...user, emailVerifiedAt: Date.now() };
        await this.saveUser(updated);
        return updated;
    }

    async updateDisplayName(userId: string, displayName: string | null): Promise<User | null> {
        const user = await this.getUser(userId);
        if (!user) return null;
        const updated: User = { ...user, displayName };
        await this.saveUser(updated);
        return updated;
    }

    async updateNewsletterOptIn(userId: string, optIn: boolean, source?: string | null): Promise<User | null> {
        const user = await this.getUser(userId);
        if (!user) return null;
        const updated: User = {
            ...user,
            newsletterOptInAt: optIn ? Date.now() : null,
            newsletterOptInSource: optIn ? (source ?? user.newsletterOptInSource ?? null) : null
        };
        await this.saveUser(updated);
        return updated;
    }

    async getActivity(userId: string): Promise<PlatformActivity> {
        const raw = await this.kv.get(activityKey(userId));
        if (!raw) return emptyPlatformActivity();
        try {
            return normalizePlatformActivity(JSON.parse(raw) as Partial<PlatformActivity>);
        } catch {
            return emptyPlatformActivity();
        }
    }

    async incrementActivity(userId: string, gameId: string, event: PlatformPlayEvent): Promise<PlatformActivity> {
        const now = Date.now();
        const activity = await this.getActivity(userId);
        const gameKey = gameId.trim() || 'unknown';
        const prior = activity.byGame[gameKey] ?? { started: 0, completed: 0 };

        if (event === 'started') {
            activity.gamesStarted += 1;
            prior.started += 1;
        } else {
            activity.gamesCompleted += 1;
            prior.completed += 1;
        }

        activity.byGame[gameKey] = prior;
        activity.lastPlayedAt = now;
        activity.updatedAt = now;
        await this.kv.put(activityKey(userId), JSON.stringify(activity));
        return activity;
    }

    async getSession(sessionId: string): Promise<AuthSessionRecord | null> {
        const raw = await this.kv.get(sessionKey(sessionId));
        if (!raw) return null;
        return JSON.parse(raw) as AuthSessionRecord;
    }

    async createSession(userId: string, ttlSeconds: number): Promise<{ sessionId: string; record: AuthSessionRecord }> {
        const sessionId = crypto.randomUUID();
        const expiresAt = Date.now() + ttlSeconds * 1000;
        const record: AuthSessionRecord = { userId, expiresAt };
        await this.kv.put(sessionKey(sessionId), JSON.stringify(record), { expirationTtl: ttlSeconds });
        return { sessionId, record };
    }

    async deleteSession(sessionId: string): Promise<void> {
        await this.kv.delete(sessionKey(sessionId));
    }

    async saveMagicLink(tokenHash: string, userId: string, ttlSeconds: number): Promise<void> {
        const record: MagicLinkRecord = { userId };
        await this.kv.put(magicKey(tokenHash), JSON.stringify(record), { expirationTtl: ttlSeconds });
    }

    /** One-time code so a game can open a session without the account cookie. */
    async createHandoff(userId: string, origin: string, ttlSeconds = 120): Promise<string> {
        const token = randomToken(32);
        const record = {
            userId,
            origin,
            expiresAt: Date.now() + ttlSeconds * 1000
        };
        await this.kv.put(handoffKey(await sha256Hex(token)), JSON.stringify(record), {
            expirationTtl: ttlSeconds
        });
        return token;
    }

    async consumeHandoff(token: string, origin: string): Promise<User | null> {
        const key = handoffKey(await sha256Hex(token));
        const raw = await this.kv.get(key);
        if (!raw) return null;
        const record = JSON.parse(raw) as { userId: string; origin: string; expiresAt: number };
        if (record.origin !== origin || record.expiresAt < Date.now()) return null;
        await this.kv.delete(key);
        const user = await this.getUser(record.userId);
        if (!user?.emailVerifiedAt) return null;
        return user;
    }

    async consumeMagicLink(tokenHash: string): Promise<string | null> {
        const raw = await this.kv.get(magicKey(tokenHash));
        if (!raw) return null;
        await this.kv.delete(magicKey(tokenHash));
        const record = JSON.parse(raw) as MagicLinkRecord;
        return record.userId;
    }

    async getEntitlement(userId: string): Promise<Entitlement | null> {
        const raw = await this.kv.get(entitlementKey(userId));
        if (!raw) return null;
        return JSON.parse(raw) as Entitlement;
    }

    async saveEntitlement(userId: string, entitlement: Entitlement): Promise<void> {
        await this.kv.put(entitlementKey(userId), JSON.stringify(entitlement));
    }

    async setEntitlementActive(userId: string, plan?: Entitlement['plan']): Promise<Entitlement> {
        const existing = (await this.getEntitlement(userId)) ?? { status: 'inactive' as const };
        const entitlement: Entitlement = {
            ...existing,
            status: 'active',
            ...(plan ? { plan } : {})
        };
        await this.saveEntitlement(userId, entitlement);
        return entitlement;
    }

    async isStripeEventProcessed(eventId: string): Promise<boolean> {
        const v = await this.kv.get(stripeEventKey(eventId));
        return v === '1';
    }

    async markStripeEventProcessed(eventId: string): Promise<void> {
        await this.kv.put(stripeEventKey(eventId), '1', { expirationTtl: 60 * 60 * 24 * 30 });
    }

    async incrementRateLimit(scope: string, id: string, windowSeconds: number, max: number): Promise<boolean> {
        const key = rateLimitKey(scope, id);
        const raw = await this.kv.get(key);
        const now = Date.now();
        let count = 0;
        let windowStart = now;
        if (raw) {
            const parsed = JSON.parse(raw) as { count: number; windowStart: number };
            if (now - parsed.windowStart < windowSeconds * 1000) {
                count = parsed.count;
                windowStart = parsed.windowStart;
            }
        }
        count += 1;
        await this.kv.put(key, JSON.stringify({ count, windowStart }), { expirationTtl: windowSeconds });
        return count <= max;
    }
}
