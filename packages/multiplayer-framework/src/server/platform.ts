export function requirePlatform<T>(platform: T | undefined | null): T {
    if (!platform) {
        throw new Error('Platform not available');
    }
    return platform;
}
