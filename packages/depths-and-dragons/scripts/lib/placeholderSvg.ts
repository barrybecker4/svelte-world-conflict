export function abbrev(value: string, len = 2): string {
    const parts = value.replace(/-/g, ' ').split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
    }
    return value.slice(0, len).toUpperCase();
}

export function escapeXml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface PlaceholderSvgOptions {
    width: number;
    height: number;
    background: string;
    lines: readonly string[];
    fontSize: number;
}

const LINE_HEIGHT_FACTOR = 1.35;
const TEXT_FILL = '#f5f5f4';
const BORDER_STROKE = '#44403c';
const FONT_FAMILY = 'system-ui,sans-serif';

function textElements(
    lines: readonly string[],
    width: number,
    height: number,
    fontSize: number
): string {
    const lineHeight = fontSize * LINE_HEIGHT_FACTOR;
    const startY = (height - lines.length * lineHeight) / 2 + fontSize;
    return lines
        .map((line, i) => {
            const y = startY + i * lineHeight;
            return `<text x="50%" y="${y}" text-anchor="middle" dominant-baseline="middle" fill="${TEXT_FILL}" font-family="${FONT_FAMILY}" font-size="${fontSize}" font-weight="600">${escapeXml(line)}</text>`;
        })
        .join('');
}

export function placeholderSvg({
    width,
    height,
    background,
    lines,
    fontSize
}: PlaceholderSvgOptions): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${background}"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="none" stroke="${BORDER_STROKE}" stroke-width="1"/>
  ${textElements(lines, width, height, fontSize)}
</svg>`;
}
