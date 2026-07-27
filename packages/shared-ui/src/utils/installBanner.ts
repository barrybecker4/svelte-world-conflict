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

export function wasInstallBannerDismissed(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        return window.localStorage.getItem(INSTALL_BANNER_DISMISSED_KEY) === '1';
    } catch {
        return false;
    }
}

export function dismissInstallBannerStorage(): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
    } catch {
        // localStorage may be unavailable in private modes.
    }
}

export function shouldShowInstallBanner(hasInstallPrompt: boolean): boolean {
    return (
        !isStandaloneMode() &&
        !wasInstallBannerDismissed() &&
        (isPhoneOrTablet() || hasInstallPrompt)
    );
}
