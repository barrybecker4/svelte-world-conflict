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
 * This should be injected at build time via Vite's define option
 * Each game can define APP_VERSION in their vite.config.js
 */
export function getGameVersion(): string {
    // Check if version is injected at build time
    if (typeof import.meta !== 'undefined' && (import.meta as any).env?.APP_VERSION) {
        return (import.meta as any).env.APP_VERSION;
    }

    // Fallback: try to get from a global variable if set
    if (typeof window !== 'undefined' && (window as any).__APP_VERSION__) {
        return (window as any).__APP_VERSION__;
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
