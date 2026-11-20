import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    INSTALL_BANNER_DISMISSED_KEY,
    dismissInstallBannerStorage,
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

    beforeEach(() => {
        local = new MemoryStorage();
        session = new MemoryStorage();
        installStorages(local, session);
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
});
