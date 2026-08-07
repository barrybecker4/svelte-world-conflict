/**
 * Diffusion image models (Flux, etc.) cannot reliably render equations, fractions,
 * exponents, or other symbolic math — they produce illegible "text soup".
 * Use this to refuse image generation when the requested illustration depends on
 * accurate notation; the teacher chat should carry those explanations instead.
 */

const MATH_NOTATION_PATTERN =
    /\b(equation|formula|expression|algebra|exponent|exponential|fraction|numerator|denominator|radical|sqrt|square\s*root|cube\s*root|nth\s*root|logarithm|polynomial|inequality|notation|symbol|solve\s+for|equals?\s+sign|superscript|subscript)\b|[=\^√∛∜₀-₉⁰-⁹]|(\d+\s*\/\s*\d+)/i;

const VISUAL_OK_HINT =
    /\b(cell|anatomy|organ|organism|molecule|dna|circuit|map|planet|ecosystem|food\s*chain|diagram\s+of\s+(a|the)\s+(cell|heart|plant|animal|earth)|geometric\s+shape|triangle|circle|polygon|3d\s+shape|cube\s+as\s+a\s+shape|sphere|pyramid\s+shape|cross[- ]section|microscope|timeline\s+chart|bar\s+chart|pie\s+chart)\b/i;

/**
 * Returns true when generating an image would likely produce garbled notation
 * rather than a useful teaching diagram.
 */
export function isUnsuitableConceptImagePrompt(prompt: string): boolean {
    const trimmed = prompt.trim();
    if (!trimmed) return true;

    // Explicit visual science/spatial metaphors can still mention mild math words
    // in passing; only auto-allow when the prompt is clearly a physical diagram.
    if (VISUAL_OK_HINT.test(trimmed) && !/equation|formula|expression\s+with|write\s+the\s+equation/i.test(trimmed)) {
        return false;
    }

    return MATH_NOTATION_PATTERN.test(trimmed);
}

export function shouldSkipConceptImage(shouldGenerate: boolean, imagePrompt: string | undefined | null): boolean {
    if (!shouldGenerate) return true;
    if (!imagePrompt?.trim()) return true;
    return isUnsuitableConceptImagePrompt(imagePrompt);
}
