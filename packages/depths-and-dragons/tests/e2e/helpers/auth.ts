import type { Page } from '@playwright/test';

function parseSessionCookie(setCookie: string): { name: string; value: string } {
    const [pair] = setCookie.split(';');
    const eq = pair.indexOf('=');
    return {
        name: pair.slice(0, eq).trim(),
        value: decodeURIComponent(pair.slice(eq + 1))
    };
}

export async function authenticateTestHost(page: Page): Promise<string> {
    await page.goto('/');
    const response = await page.request.post('/api/e2e/setup-auth', { timeout: 10000 });
    const contentType = response.headers()['content-type'] ?? '';
    const body = await response.text();
    if (!contentType.includes('application/json')) {
        throw new Error(
            `E2E auth setup returned non-JSON (${response.status()} ${contentType}): ${body.slice(0, 200)}`
        );
    }
    const json = JSON.parse(body) as { cookie?: string; error?: string };

    if (!response.ok() || !json.cookie) {
        throw new Error(`E2E auth setup failed: ${JSON.stringify(json)}`);
    }

    const parsed = parseSessionCookie(json.cookie);
    await page.context().addCookies([
        {
            name: parsed.name,
            value: parsed.value,
            domain: 'localhost',
            path: '/',
            httpOnly: true,
            sameSite: 'Lax'
        }
    ]);

    return json.cookie;
}

export function authCookieHeader(setCookie: string): Record<string, string> {
    const parsed = parseSessionCookie(setCookie);
    return { Cookie: `${parsed.name}=${parsed.value}` };
}
