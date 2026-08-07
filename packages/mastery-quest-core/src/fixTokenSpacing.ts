/**
 * Workers AI sometimes serializes numeric tokens as JSON numbers instead of strings,
 * silently dropping the leading space that is part of the token in Llama's tokenizer
 * (e.g. the token " 4" arrives as {"response":4} → "4" instead of " 4").
 * This repairs the two most common visible artefacts:
 *   "what is4 + 2?"  →  "what is 4 + 2?"
 *   "8 -3?"          →  "8 - 3?"
 *
 * Apply to the full accumulated string after every token so streamed text matches
 * the persisted message (avoids an abrupt reformat when the stream commits).
 */
export function fixTokenSpacing(text: string): string {
    // Word character immediately followed by a digit: "is4" → "is 4"
    text = text.replace(/([a-zA-Z])(\d)/g, '$1 $2');
    // Arithmetic operator immediately followed by a digit, when the operator itself
    // has a space before it (binary operator, not unary sign): "8 -3" → "8 - 3"
    text = text.replace(/([ ])([+\-*/])(\d)/g, '$1$2 $3');
    return text;
}
