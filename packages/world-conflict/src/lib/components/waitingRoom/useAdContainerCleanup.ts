/**
 * Sets up periodic cleanup of empty AdSense containers.
 * Call from a component's $effect and return the result as the effect cleanup.
 */
export function useAdContainerCleanup(): () => void {
    if (typeof window === 'undefined') return () => {};

    const cleanup = () => {
        const adContainer = document.querySelector('.ad-container');
        if (adContainer) {
            const emptyHosts = adContainer.querySelectorAll('div[id^="aswift_"][id$="_host"]');
            emptyHosts.forEach(host => {
                const iframe = host.querySelector('iframe');
                if (!iframe || iframe.offsetHeight === 0) {
                    host.remove();
                }
            });
            if (
                adContainer.children.length === 0 ||
                (adContainer.children.length === 1 && adContainer.querySelector('div[id^="aswift_"]'))
            ) {
                (adContainer as HTMLElement).style.display = 'none';
            }
        }
    };

    const timer = setTimeout(cleanup, 2000);
    const interval = setInterval(cleanup, 3000);

    return () => {
        clearTimeout(timer);
        clearInterval(interval);
    };
}
