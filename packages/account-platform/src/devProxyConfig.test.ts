import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('local account dev proxy', () => {
    it('starts wrangler from a config without pages_build_output_dir', () => {
        const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
            scripts: { 'dev:wrangler': string };
        };
        const script = pkg.scripts['dev:wrangler'];
        expect(script).toContain('cd dev-proxy');
        expect(script).toContain('--show-interactive-dev-session=false');

        const devToml = readFileSync('dev-proxy/wrangler.toml', 'utf8');
        expect(devToml).not.toMatch(/^pages_build_output_dir\s*=/m);
        expect(devToml).toContain('AUTH_KV');

        const prodToml = readFileSync('wrangler.toml', 'utf8');
        expect(prodToml).toContain('pages_build_output_dir = "dist"');
    });

    it('points Vite at the same v3 KV directory Wrangler uses', () => {
        const accountVite = readFileSync('vite.config.js', 'utf8');
        const questVite = readFileSync('../mastery-quest/vite.config.js', 'utf8');
        const questPkg = JSON.parse(readFileSync('../mastery-quest/package.json', 'utf8')) as {
            scripts: { 'dev:wrangler': string };
        };
        expect(accountVite).toContain('local-sso/v3');
        expect(questVite).toContain('local-sso/v3');
        expect(questPkg.scripts['dev:wrangler']).toContain('cd dev-proxy');
        const questDevToml = readFileSync('../mastery-quest/dev-proxy/wrangler.toml', 'utf8');
        expect(questDevToml).not.toMatch(/^pages_build_output_dir\s*=/m);
        expect(questDevToml).toContain('AUTH_KV');
    });
});
