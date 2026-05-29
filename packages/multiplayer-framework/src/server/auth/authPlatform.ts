import type { AuthKV } from './AuthStorage';

export interface AuthPlatform {
    env?: Record<string, unknown> & { AUTH_KV?: AuthKV };
}

export function getAuthKv(platform: AuthPlatform | undefined): AuthKV | undefined {
    const kv = platform?.env?.AUTH_KV;
    return kv as AuthKV | undefined;
}

export function isLocalDevHostname(hostname: string): boolean {
    return hostname === 'localhost' || hostname === '127.0.0.1';
}

export function isLocalDevRequest(request: Request): boolean {
    try {
        return isLocalDevHostname(new URL(request.url).hostname);
    } catch {
        return false;
    }
}
