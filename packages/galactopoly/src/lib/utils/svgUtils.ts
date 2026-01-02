/**
 * Extract inner content from SVG string (remove outer <svg> tag and white background, replace black with currentColor)
 * @param svgString - The full SVG string including the <svg> tag
 * @returns The inner SVG content with styling adjustments
 */
export function extractSvgContent(svgString: string): string {
    const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
    if (!match) return svgString;
    // Remove the white background rect and replace black fills/strokes with currentColor
    return match[1]
        .replace(/<rect[^>]*fill="#fff"[^>]*\/>/g, '')
        .replace(/fill="#000"/g, 'fill="currentColor"')
        .replace(/stroke="#000"/g, 'stroke="currentColor"');
}

