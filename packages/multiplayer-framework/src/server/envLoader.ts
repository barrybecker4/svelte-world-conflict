/**
 * Utility to load environment variables from .dev.vars file
 * Used when running vite dev (which doesn't use Wrangler)
 * Only works in Node.js environment (SvelteKit server), not in Cloudflare Workers
 */

let cachedEnv: Record<string, string> | null = null;

/**
 * Load .dev.vars file from monorepo root
 * Returns empty object if file doesn't exist or can't be read
 * Only works in Node.js environment (SvelteKit server context)
 */
async function loadDevVars(): Promise<Record<string, string>> {
    if (cachedEnv !== null) {
        return cachedEnv;
    }

    cachedEnv = {};

    // Only try to load in Node.js environment (SvelteKit server context)
    const nodeProcess = globalThis as any;
    if (typeof nodeProcess.process === 'undefined' || !nodeProcess.process?.versions?.node) {
        return cachedEnv;
    }

    try {
        // Dynamic import for Node.js modules (available in Node.js ESM)
        let fs: any;
        let path: any;

        try {
            // In Vite/ESM environment, we use dynamic imports with string variables to avoid build-time errors
            const fsModuleName = 'node:fs';
            const pathModuleName = 'node:path';
            const urlModuleName = 'node:url';
            fs = await import(/* @vite-ignore */ fsModuleName);
            path = await import(/* @vite-ignore */ pathModuleName);
            const url = await import(/* @vite-ignore */ urlModuleName);

            // Handle the case where they are default exports or named exports
            if (fs.default) fs = fs.default;
            if (path.default) path = path.default;

            const fileURLToPath = url.fileURLToPath || (url.default && url.default.fileURLToPath);

            // Starting points to check for .dev.vars
            const searchPaths: string[] = [];

            // Try to find from current file path if available
            try {
                const currentFile = fileURLToPath(import.meta.url);
                let currentDir = path.dirname(currentFile);
                searchPaths.push(currentDir);
                searchPaths.push(path.resolve(currentDir, '..'));
                searchPaths.push(path.resolve(currentDir, '../..'));
                searchPaths.push(path.resolve(currentDir, '../../..'));
                searchPaths.push(path.resolve(currentDir, '../../../..'));
            } catch (e) {
                // Fallback to cwd if import.meta.url fails
            }

            // 1. Current working directory
            const cwd = nodeProcess.process.cwd();
            if (!searchPaths.includes(cwd)) searchPaths.push(cwd);
            const parentCwd = path.resolve(cwd, '..');
            if (!searchPaths.includes(parentCwd)) searchPaths.push(parentCwd);

            console.log('[envLoader] STARTING LOAD. CWD:', cwd);

            for (let currentDir of searchPaths) {
                const devVarsPath = path.resolve(currentDir, '.dev.vars');
                console.log(`[envLoader] Checking path: ${devVarsPath}`);

                if (fs.existsSync(devVarsPath)) {
                    console.log('[envLoader] FOUND .dev.vars at:', devVarsPath);
                    try {
                        const content = fs.readFileSync(devVarsPath, 'utf-8');
                        const lines = content.split('\n');
                        for (const line of lines) {
                            const trimmed = line.trim();
                            if (trimmed && !trimmed.startsWith('#')) {
                                const equalIndex = trimmed.indexOf('=');
                                if (equalIndex > 0) {
                                    const key = trimmed.substring(0, equalIndex).trim();
                                    const value = trimmed.substring(equalIndex + 1).trim();
                                    // Remove quotes if present
                                    const unquotedValue = value.replace(/^["']|["']$/g, '');
                                    cachedEnv![key] = unquotedValue;
                                    // Don't log the actual value if it looks like a secret
                                    const logValue =
                                        key.includes('KEY') || key.includes('SECRET') ? '********' : unquotedValue;
                                    console.log(`[envLoader]   + ${key}=${logValue}`);
                                }
                            }
                        }
                        console.log('[envLoader] SUCCESSFULLY LOADED', Object.keys(cachedEnv!).length, 'variables');
                        return cachedEnv; // Stop searching once found
                    } catch (err) {
                        console.error('[envLoader] FAILED TO READ .dev.vars:', err);
                    }
                }
            }
            console.warn('[envLoader] FINISHED SEARCH: .dev.vars not found in any checked paths.');
        } catch (e) {
            console.warn('[envLoader] Dynamic import failed:', e);
        }
    } catch (error) {
        console.warn('[envLoader] UNEXPECTED ERROR:', error);
    }

    return cachedEnv;
}

/**
 * Get environment variables, with fallback to .dev.vars for local development
 */
export async function getEnv(platformEnv?: Record<string, unknown>): Promise<Record<string, unknown>> {
    console.log('[getEnv] platformEnv keys:', platformEnv ? Object.keys(platformEnv) : 'undefined');

    // If platform.env is provided and has our specific variables, use it
    if (platformEnv && (platformEnv.RESEND_API_KEY || platformEnv.EMAIL_ENDPOINT)) {
        console.log('[getEnv] Using platformEnv (has feedback variables)');
        return platformEnv;
    }

    console.log('[getEnv] Falling back to .dev.vars loader');
    // Fallback to .dev.vars for local development with vite dev
    return await loadDevVars();
}
