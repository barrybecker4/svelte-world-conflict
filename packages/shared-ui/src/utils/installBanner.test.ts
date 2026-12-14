import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    INSTALL_BANNER_DISMISSED_KEY,
    buildInstallBannerDismissCookie,
    dismissInstallBannerStorage,
    installBannerCookieDomain,
    readInstallBannerDismissedCookie,
    resetInstallBannerDismissalForTests,
    wasInstallBannerDismissed
} from './installBanner';

class MemoryStorage {
    private items = new Map<string, string>();
    getItem(key: string) {
        return this.items.get(key) ?? null;
    }
    setItem(key: string, value: string) {
        this.items.set(key, value);
    }
    clear() {
        this.items.clear();
    }
}

class ThrowingStorage {
    getItem(): string | null {
        throw new Error('SecurityError');
    }
    setItem(): void {
        throw new Error('QuotaExceededError');
    }
}

function installStorages(local: unknown, session: unknown) {
    Object.defineProperty(window, 'localStorage', { value: local, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: session, configurable: true });
}

describe('install banner dismissal', () => {
    let local: MemoryStorage;
    let session: MemoryStorage;
    let cookieJar: string;

    beforeEach(() => {
        local = new MemoryStorage();
        session = new MemoryStorage();
        cookieJar = '';
        installStorages(local, session);
        Object.defineProperty(document, 'cookie', {
            configurable: true,
            get: () => cookieJar,
            set: (value: string) => {
                const [pair] = value.split(';');
                const [key] = pair.split('=');
                const others = cookieJar
                    .split(';')
                    .map(p => p.trim())
                    .filter(Boolean)
                    .filter(p => !p.startsWith(`${key}=`));
                cookieJar = [...others, pair.trim()].join('; ');
            }
        });
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { hostname: 'snake.barrybecker4.org', protocol: 'https:' }
        });
    });

    afterEach(() => {
        resetInstallBannerDismissalForTests();
    });

    it('persists "Not now" in localStorage', () => {
        expect(wasInstallBannerDismissed()).toBe(false);
        dismissInstallBannerStorage();
        expect(local.getItem(INSTALL_BANNER_DISMISSED_KEY)).toBe('1');

        resetInstallBannerDismissalForTests();
        expect(wasInstallBannerDismissed()).toBe(true);
    });

    it('stays dismissed for the page load when web storage throws', () => {
        installStorages(new ThrowingStorage(), new ThrowingStorage());

        dismissInstallBannerStorage();

        expect(wasInstallBannerDismissed()).toBe(true);
    });

    it('falls back to sessionStorage when localStorage was not kept', () => {
        dismissInstallBannerStorage();
        local.clear();
        resetInstallBannerDismissalForTests();

        expect(wasInstallBannerDismissed()).toBe(true);
    });

    it('writes a parent-domain cookie for hub + game subdomains', () => {
        expect(installBannerCookieDomain('snake.barrybecker4.org')).toBe('.barrybecker4.org');
        expect(installBannerCookieDomain('barrybecker4.org')).toBe('.barrybecker4.org');
        expect(installBannerCookieDomain('localhost')).toBeNull();

        const cookie = buildInstallBannerDismissCookie('web-hockey.barrybecker4.org', true);
        expect(cookie).toContain(`${INSTALL_BANNER_DISMISSED_KEY}=1`);
        expect(cookie).toContain('domain=.barrybecker4.org');
        expect(cookie).toContain('Secure');

        dismissInstallBannerStorage();
        resetInstallBannerDismissalForTests();
        local.clear();
        session.clear();
        expect(readInstallBannerDismissedCookie(cookieJar)).toBe(true);
        expect(wasInstallBannerDismissed()).toBe(true);
    });
});
