/**
 * Browser and device detection utilities
 */

export interface BrowserInfo {
    name: string;
    version: string;
}

export interface DeviceInfo {
    type: 'mobile' | 'tablet' | 'desktop';
    name: string;
}

/**
 * Detect browser name and version from user agent
 */
export function detectBrowser(): BrowserInfo {
    if (typeof window === 'undefined' || !navigator.userAgent) {
        return { name: 'Unknown', version: 'Unknown' };
    }

    const ua = navigator.userAgent;

    // Chrome (including Edge Chromium)
    if (ua.includes('Edg/')) {
        const match = ua.match(/Edg\/(\d+)/);
        return { name: 'Edge', version: match ? match[1] : 'Unknown' };
    }

    if (ua.includes('Chrome/') && !ua.includes('Edg/')) {
        const match = ua.match(/Chrome\/(\d+)/);
        return { name: 'Chrome', version: match ? match[1] : 'Unknown' };
    }

    // Firefox
    if (ua.includes('Firefox/')) {
        const match = ua.match(/Firefox\/(\d+)/);
        return { name: 'Firefox', version: match ? match[1] : 'Unknown' };
    }

    // Safari (must check before Chrome since Chrome includes Safari in UA)
    if (ua.includes('Safari/') && !ua.includes('Chrome/')) {
        const match = ua.match(/Version\/(\d+)/);
        return { name: 'Safari', version: match ? match[1] : 'Unknown' };
    }

    // Opera
    if (ua.includes('Opera/') || ua.includes('OPR/')) {
        const match = ua.match(/(?:Opera|OPR)\/(\d+)/);
        return { name: 'Opera', version: match ? match[1] : 'Unknown' };
    }

    return { name: 'Unknown', version: 'Unknown' };
}

/**
 * Detect device type and name from user agent
 */
export function detectDevice(): DeviceInfo {
    if (typeof window === 'undefined' || !navigator.userAgent) {
        return { type: 'desktop', name: 'Unknown' };
    }

    const ua = navigator.userAgent.toLowerCase();

    // Mobile detection
    const isMobile = /android|webos|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua);
    const isTablet = /ipad|android(?!.*mobile)|tablet/i.test(ua);

    if (isMobile && !isTablet) {
        // Try to detect specific mobile device
        if (ua.includes('iphone')) {
            return { type: 'mobile', name: 'iPhone' };
        }
        if (ua.includes('android')) {
            return { type: 'mobile', name: 'Android Mobile' };
        }
        if (ua.includes('ipod')) {
            return { type: 'mobile', name: 'iPod' };
        }
        return { type: 'mobile', name: 'Mobile Device' };
    }

    if (isTablet) {
        if (ua.includes('ipad')) {
            return { type: 'tablet', name: 'iPad' };
        }
        if (ua.includes('android')) {
            return { type: 'tablet', name: 'Android Tablet' };
        }
        return { type: 'tablet', name: 'Tablet' };
    }

    // Desktop detection
    if (ua.includes('mac')) {
        return { type: 'desktop', name: 'Mac' };
    }
    if (ua.includes('win')) {
        return { type: 'desktop', name: 'Windows' };
    }
    if (ua.includes('linux')) {
        return { type: 'desktop', name: 'Linux' };
    }

    return { type: 'desktop', name: 'Desktop' };
}

/**
 * Get formatted browser string (e.g., "Chrome 120")
 */
export function getBrowserString(): string {
    const browser = detectBrowser();
    return `${browser.name} ${browser.version}`;
}

/**
 * Get formatted device string (e.g., "iPhone" or "Windows Desktop")
 */
export function getDeviceString(): string {
    const device = detectDevice();
    return device.name;
}
