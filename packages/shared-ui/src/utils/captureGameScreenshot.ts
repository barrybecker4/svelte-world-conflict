/**
 * Capture the visible game viewport for bug reports.
 * Best-effort: returns null on failure rather than throwing.
 */

import { domToJpeg } from 'modern-screenshot';

/** Longest side cap so payloads stay email-friendly. */
const MAX_WIDTH_PX = 1280;

/** ~1.5MB base64 data URL ceiling. */
const MAX_DATA_URL_LENGTH = 1_500_000;

const JPEG_QUALITY = 0.7;

function shouldIncludeNode(node: Node): boolean {
    if (!(node instanceof Element)) return true;
    if (node.classList.contains('modal-backdrop')) return false;
    return true;
}

/**
 * Capture document.body as a JPEG data URL, excluding open modals.
 */
export async function captureGameScreenshot(): Promise<string | null> {
    if (typeof document === 'undefined' || !document.body) {
        return null;
    }

    try {
        const viewportWidth = Math.max(window.innerWidth || 1, 1);
        const scale = Math.min(1, MAX_WIDTH_PX / viewportWidth);

        const dataUrl = await domToJpeg(document.body, {
            quality: JPEG_QUALITY,
            scale,
            filter: shouldIncludeNode,
            timeout: 10_000,
            backgroundColor: '#0f172a'
        });

        if (!dataUrl || !dataUrl.startsWith('data:image/jpeg')) {
            return null;
        }

        if (dataUrl.length > MAX_DATA_URL_LENGTH) {
            return null;
        }

        return dataUrl;
    } catch {
        return null;
    }
}
