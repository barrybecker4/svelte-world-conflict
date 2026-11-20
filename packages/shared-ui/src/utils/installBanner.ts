export const INSTALL_BANNER_DISMISSED_KEY = 'onlineGamesInstallBannerDismissed';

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

export function wasInstallBannerDismissed(): boolean {
    if (dismissedThisPageLoad) return true;
    if (typeof window === 'undefined') return false;
    return readFlag(() => window.localStorage) || readFlag(() => window.sessionStorage);
}

export function dismissInstallBannerStorage(): void {
    dismissedThisPageLoad = true;
    if (typeof window === 'undefined') return;
    writeFlag(() => window.localStorage);
    writeFlag(() => window.sessionStorage);
}

/** Test-only: forget the in-memory dismissal. */
export function resetInstallBannerDismissalForTests(): void {
    dismissedThisPageLoad = false;
}

export function shouldShowInstallBanner(hasInstallPrompt: boolean): boolean {
    return !isStandaloneMode() && !wasInstallBannerDismissed() && (isPhoneOrTablet() || hasInstallPrompt);
}
