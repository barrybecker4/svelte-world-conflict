export function normalizeVerifyRedirectLocation(
    path: string,
    origin: string,
    appBaseUrl: string
): string {
    try {
        const loc = new URL(path, origin);
        if (loc.origin === origin) {
            return loc.pathname + loc.search;
        }
    } catch {
        if (path.startsWith(appBaseUrl)) {
            return path.slice(appBaseUrl.length) || '/';
        }
    }
    return path;
}
