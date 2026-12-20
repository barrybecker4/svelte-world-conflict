import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const packagesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../');
const NON_GAME_PACKAGES = new Set(['account-platform', 'usage-stats', 'shared-ui']);

function gamePackages(): string[] {
    return readdirSync(packagesDir, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && !NON_GAME_PACKAGES.has(entry.name))
        .map(entry => entry.name)
        .filter(name => existsSync(join(packagesDir, name, 'src/app.html')))
        .sort();
}

function readAppHtml(pkg: string): string {
    return readFileSync(join(packagesDir, pkg, 'src/app.html'), 'utf8');
}

function metaContent(html: string, attr: 'name' | 'property', key: string): string | null {
    const pattern = new RegExp(
        `<meta\\s+[^>]*${attr}=["']${key}["'][^>]*content=["']([^"']+)["']|<meta\\s+[^>]*content=["']([^"']+)["'][^>]*${attr}=["']${key}["']`,
        'i'
    );
    const match = html.match(pattern);
    return match?.[1] ?? match?.[2] ?? null;
}

function jpegSize(path: string): { width: number; height: number } {
    const buf = readFileSync(path);
    expect(buf[0]).toBe(0xff);
    expect(buf[1]).toBe(0xd8);
    let offset = 2;
    while (offset < buf.length) {
        if (buf[offset] !== 0xff) break;
        const marker = buf[offset + 1];
        const size = buf.readUInt16BE(offset + 2);
        if (marker >= 0xc0 && marker <= 0xc3) {
            return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
        }
        offset += 2 + size;
    }
    throw new Error(`Could not read JPEG size for ${path}`);
}

describe('game social preview tags', () => {
    const games = gamePackages();

    it('finds every game package with app.html', () => {
        expect(games.length).toBeGreaterThanOrEqual(20);
        expect(games).toContain('world-conflict');
        expect(games).toContain('snake');
        expect(games).not.toContain('account-platform');
    });

    it.each(games)('%s app.html has a meta description and Open Graph tags', pkg => {
        const html = readAppHtml(pkg);
        const description = metaContent(html, 'name', 'description');
        expect(description, `${pkg} is missing meta description`).toBeTruthy();
        expect(description!.length).toBeGreaterThan(12);

        expect(metaContent(html, 'property', 'og:title'), `${pkg} is missing og:title`).toBeTruthy();
        expect(metaContent(html, 'property', 'og:description'), `${pkg} is missing og:description`).toBeTruthy();
        expect(metaContent(html, 'property', 'og:type')).toBe('website');
        const ogUrl = metaContent(html, 'property', 'og:url');
        expect(ogUrl, `${pkg} is missing og:url`).toBeTruthy();
        expect(ogUrl).toMatch(/^https:\/\//);
        const ogImage = metaContent(html, 'property', 'og:image');
        expect(ogImage, `${pkg} is missing og:image`).toBeTruthy();
        expect(ogImage).toMatch(/^https:\/\/.+\/og-image\.jpg$/);
        expect(metaContent(html, 'name', 'twitter:card')).toBe('summary_large_image');
        const twitterImage = metaContent(html, 'name', 'twitter:image');
        expect(twitterImage, `${pkg} is missing twitter:image`).toBeTruthy();
        expect(twitterImage).toMatch(/^https:\/\/.+\/og-image\.jpg$/);
    });

    it.each(games)('%s ships a 1200×630 og-image.jpg', pkg => {
        const imagePath = join(packagesDir, pkg, 'static/og-image.jpg');
        expect(existsSync(imagePath), `${pkg} is missing static/og-image.jpg`).toBe(true);
        expect(jpegSize(imagePath)).toEqual({ width: 1200, height: 630 });
    });
});
