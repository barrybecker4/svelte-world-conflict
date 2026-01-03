/**
 * Extract inner content from SVG string (remove outer <svg> tag and white background)
 * @param svgString - The full SVG string including the <svg> tag
 * @returns The inner SVG content with styling adjustments
 */
export function extractSvgContent(svgString: string): string {
    const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
    if (!match) return svgString;
    // Remove the white background rect 
    return match[1]
        .replace(/<rect[^>]*fill="#fff"[^>]*\/>/g, '');
}

