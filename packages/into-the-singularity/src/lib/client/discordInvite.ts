/**
 * Permanent Discord invite URL for community / LFG / voice (build-time via VITE_DISCORD_INVITE_URL).
 * Empty when unset so UI can hide the link in local dev or forks.
 */
export function getDiscordInviteUrl(): string {
    const v = import.meta.env.VITE_DISCORD_INVITE_URL;
    if (typeof v !== 'string') return '';
    const t = v.trim();
    return t.length > 0 ? t : '';
}
