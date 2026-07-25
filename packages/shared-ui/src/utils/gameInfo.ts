/// <reference path="../ambient.d.ts" />

/**
 * Game information detection utilities
 */

/**
 * Get game name from the current URL/path
 * This works by checking the pathname for game-specific routes
 */
export function getGameName(): string {
    if (typeof window === 'undefined') {
        return 'Unknown';
    }

    const pathname = window.location.pathname.toLowerCase();

    if (pathname.includes('galactic-conflict') || pathname.includes('galacticconflict')) {
        return 'Galactic Conflict';
    }
    if (pathname.includes('world-conflict') || pathname.includes('worldconflict')) {
        return 'World Conflict';
    }
    if (pathname.includes('galactopoly')) {
        return 'Galactopoly';
    }
    if (pathname.includes('into-the-singularity') || pathname.includes('intothesingularity')) {
        return 'Into the Singularity';
    }

    // Fallback: try to get from document title
    if (typeof document !== 'undefined' && document.title) {
        const title = document.title.toLowerCase();
        if (title.includes('galactic conflict')) return 'Galactic Conflict';
        if (title.includes('world conflict')) return 'World Conflict';
        if (title.includes('galactopoly')) return 'Galactopoly';
        if (title.includes('singularity')) return 'Into the Singularity';
    }

    return 'Unknown Game';
}

/**
 * Get game version
 * Prefer the Vite `define` value (`__APP_VERSION__` from package.json) that each
 * game injects at build time. Games should still pass `gameVersion` explicitly.
 */
export function getGameVersion(): string {
    if (typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__) {
        return __APP_VERSION__;
    }

    if (typeof import.meta !== 'undefined' && (import.meta as any).env?.APP_VERSION) {
        return (import.meta as any).env.APP_VERSION;
    }

    if (typeof window !== 'undefined' && window.__APP_VERSION__) {
        return window.__APP_VERSION__;
    }

    return 'Unknown';
}

/**
 * Set game name explicitly (useful when pathname detection doesn't work)
 * This can be called from game-specific code if needed
 */
let explicitGameName: string | null = null;

export function setGameName(name: string): void {
    explicitGameName = name;
}

export function getGameNameWithOverride(): string {
    if (explicitGameName) {
        return explicitGameName;
    }
    return getGameName();
}
