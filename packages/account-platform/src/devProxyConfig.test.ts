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
});
