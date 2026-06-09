import { isLocalNodeDev } from '../runtimeUtils';

export function verifyServiceAuth(request: Request, env?: Record<string, unknown>): boolean {
    const secret = env?.SERVICE_AUTH_SECRET as string | undefined;
    if (!secret) return isLocalNodeDev();
    return request.headers.get('X-Service-Auth') === secret;
}
