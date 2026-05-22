import { describe, expect, it } from 'vitest';
import { abbrev, escapeXml, placeholderSvg } from './placeholderSvg';

describe('abbrev', () => {
    it('builds initials from the first two words', () => {
        expect(abbrev('Half Elf')).toBe('HE');
        expect(abbrev('Dragon Born')).toBe('DB');
    });

    it('treats hyphens as word separators', () => {
        expect(abbrev('Half-Orc')).toBe('HO');
        expect(abbrev('Half-Elf')).toBe('HE');
    });

    it('uppercases and truncates a single word to len', () => {
        expect(abbrev('Cleric')).toBe('CL');
        expect(abbrev('Druid', 3)).toBe('DRU');
    });

    it('handles single-character input', () => {
        expect(abbrev('a')).toBe('A');
    });
});

describe('escapeXml', () => {
    it('escapes the three XML metacharacters', () => {
        expect(escapeXml('5 < 10 & 10 > 5')).toBe('5 &lt; 10 &amp; 10 &gt; 5');
    });

    it('escapes ampersands before angle brackets to avoid double-escaping', () => {
        expect(escapeXml('&lt;')).toBe('&amp;lt;');
    });

    it('returns unchanged text when no metacharacters are present', () => {
        expect(escapeXml('Plain text 123')).toBe('Plain text 123');
    });
});

describe('placeholderSvg', () => {
    const baseOptions = {
        width: 100,
        height: 50,
        background: '#123456',
        lines: ['Hello'],
        fontSize: 12
    };

    it('emits valid SVG dimensions and viewport', () => {
        const svg = placeholderSvg(baseOptions);
        expect(svg).toContain('<svg');
        expect(svg).toContain('width="100"');
        expect(svg).toContain('height="50"');
        expect(svg).toContain('viewBox="0 0 100 50"');
    });

    it('uses the supplied background color', () => {
        const svg = placeholderSvg(baseOptions);
        expect(svg).toContain('fill="#123456"');
    });

    it('renders one <text> per line', () => {
        const svg = placeholderSvg({ ...baseOptions, lines: ['a', 'b', 'c'] });
        expect((svg.match(/<text /g) ?? []).length).toBe(3);
    });

    it('escapes XML metacharacters in line text', () => {
        const svg = placeholderSvg({ ...baseOptions, lines: ['A & <B>'] });
        expect(svg).toContain('A &amp; &lt;B&gt;');
        expect(svg).not.toContain('A & <B>');
    });

    it('uses the requested font size', () => {
        const svg = placeholderSvg({ ...baseOptions, fontSize: 24 });
        expect(svg).toContain('font-size="24"');
    });
});
