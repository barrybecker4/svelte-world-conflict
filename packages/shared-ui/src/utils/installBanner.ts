export const INSTALL_BANNER_DISMISSED_KEY = 'onlineGamesInstallBannerDismissed';

/** Shared across hub + *.barrybecker4.org game subdomains when set. */
const INSTALL_BANNER_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365;

export function isStandaloneMode(): boolean {
    if (typeof window === 'undefined') return true;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const iOSStandalone = nav.standalone === true;
    const displayModeStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const displayModeFullscreen = window.matchMedia('(display-mode: fullscreen)').matches;
    return iOSStandalone || displayModeStandalone || displayModeFullscreen;
}

export function isIosDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent || '';
    const platform = window.navigator.platform || '';
    const touchPoints = window.navigator.maxTouchPoints || 0;
    const iosUA = /iphone|ipad|ipod/i.test(ua);
    const iPadDesktopMode = /mac/i.test(platform) && touchPoints > 1;
    return iosUA || iPadDesktopMode;
}

export function isPhoneOrTablet(): boolean {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent || '';
    const platform = window.navigator.platform || '';
    const touchPoints = window.navigator.maxTouchPoints || 0;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const noHover = window.matchMedia('(hover: none)').matches;
    const mobileUA = /iphone|ipad|ipod|android|mobile/i.test(ua);
    const iPadDesktopMode = /mac/i.test(platform) && touchPoints > 1;
    return (coarse && noHover) || mobileUA || iPadDesktopMode;
}

/** Survives remounts and a late `beforeinstallprompt` even when web storage is unavailable. */
let dismissedThisPageLoad = false;

function readFlag(storage: () => Storage): boolean {
    try {
        return storage().getItem(INSTALL_BANNER_DISMISSED_KEY) === '1';
    } catch {
        return false;
    }
}

function writeFlag(storage: () => Storage): void {
    try {
        storage().setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
    } catch {
        // Storage may be unavailable or full in private modes.
    }
}

/** Parent-domain cookie so dismiss sticks across hub and game subdomains. */
export function installBannerCookieDomain(hostname: string): string | null {
    if (hostname === 'barrybecker4.org' || hostname.endsWith('.barrybecker4.org')) {
        return '.barrybecker4.org';
    }
    return null;
}

export function readInstallBannerDismissedCookie(
    cookieSource: string = typeof document !== 'undefined' ? document.cookie : ''
): boolean {
    const parts = cookieSource.split(';');
    for (const part of parts) {
        const [rawKey, ...rest] = part.trim().split('=');
        if (rawKey === INSTALL_BANNER_DISMISSED_KEY && rest.join('=') === '1') {
            return true;
        }
    }
    return false;
}

export function buildInstallBannerDismissCookie(hostname: string, secure: boolean): string {
    const attrs = [
        `${INSTALL_BANNER_DISMISSED_KEY}=1`,
        'path=/',
        `max-age=${INSTALL_BANNER_COOKIE_MAX_AGE_SEC}`,
        'SameSite=Lax'
    ];
    const domain = installBannerCookieDomain(hostname);
    if (domain) attrs.push(`domain=${domain}`);
    if (secure) attrs.push('Secure');
    return attrs.join('; ');
}

function writeDismissCookie(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    try {
        document.cookie = buildInstallBannerDismissCookie(
            window.location.hostname,
            window.location.protocol === 'https:'
        );
    } catch {
        // Cookie may be blocked.
    }
}

export function wasInstallBannerDismissed(): boolean {
    if (dismissedThisPageLoad) return true;
    if (typeof window === 'undefined') return false;
    if (readInstallBannerDismissedCookie()) return true;
    return readFlag(() => window.localStorage) || readFlag(() => window.sessionStorage);
}

export function dismissInstallBannerStorage(): void {
    dismissedThisPageLoad = true;
    if (typeof window === 'undefined') return;
    writeFlag(() => window.localStorage);
    writeFlag(() => window.sessionStorage);
    writeDismissCookie();
}

/** Test-only: forget the in-memory dismissal. */
export function resetInstallBannerDismissalForTests(): void {
    dismissedThisPageLoad = false;
}

export function shouldShowInstallBanner(hasInstallPrompt: boolean): boolean {
    return !isStandaloneMode() && !wasInstallBannerDismissed() && (isPhoneOrTablet() || hasInstallPrompt);
}
