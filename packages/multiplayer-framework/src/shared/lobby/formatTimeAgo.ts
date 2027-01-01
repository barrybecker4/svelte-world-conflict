/**
 * Formats time ago from timestamp for lobby displays
 */
export function formatTimeAgo(timestamp: number): string {
    const now = Date.now();
    const diff = now - timestamp;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);

    if (seconds < 5) return 'Just now';
    if (seconds < 15) return '10 seconds ago';
    if (seconds < 40) return '30 seconds ago';
    if (seconds < 120) return '1 minute ago';
    if (minutes < 60) return `${minutes} minutes ago`;

    const hours = Math.floor(minutes / 60);
    if (hours === 1) return '1 hour ago';
    return `${hours} hours ago`;
}
