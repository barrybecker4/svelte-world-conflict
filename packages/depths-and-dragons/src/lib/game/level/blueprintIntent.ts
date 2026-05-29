export function hasBlueprintTownIntent(text: string): boolean {
    return /\b(?:town|oakhurst|market\s+square)\b/i.test(text.toLowerCase());
}

/** True when prose clearly describes leaving upward to the surface, not ambient location words. */
export function hasBlueprintAscendIntent(text: string): boolean {
    const lower = text.toLowerCase();
    return (
        /\b(?:back\s+(?:up\s+)?to\s+(?:the\s+)?(?:surface|daylight|open\s+air|ravine(?:\s+(?:edge|top|mouth|rim|mouth))?)|stairs?\s+up|up\s+the\s+stairs?)\b/i.test(
            lower
        ) ||
        /\b(?:climb(?:s|ed|ing)?|ascend(?:s|ed|ing)?|emerge(?:s|d)?)\s+(?:back\s+)?(?:up\s+)?(?:the\s+)?(?:stairs?|to\s+(?:the\s+)?(?:surface|daylight|ravine))\b/i.test(
            lower
        ) ||
        /\b(?:exit(?:s|ed|ing)?|leave(?:s|d|ing)?|return(?:s|ed|ing)?|retreat(?:s|ed|ing)?|flee(?:s|ed|ing)?)\s+(?:from\s+)?(?:the\s+)?(?:citadel|dungeon|cave|depths|underground|dark)\b/i.test(
            lower
        ) ||
        /\b(?:return(?:s|ed|ing)?|head(?:s|ed|ing)?|go(?:es|ne|ing)?)\s+(?:back\s+)?to\s+(?:the\s+)?(?:surface|ravine(?:\s+(?:edge|top|mouth|rim))?)\b/i.test(
            lower
        )
    );
}

export function hasBlueprintTravelIntent(text: string): boolean {
    if (!text.trim()) return false;
    const lower = text.toLowerCase();
    const returnToStart =
        /\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back|head(?:s|ed|ing)?\s+back|walk(?:s|ed|ing)?\s+back|back\s+to)\s+(?:to\s+)?(?:the\s+)?(?:start(?:ing\s+(?:point|spot|area))?|ravine\s+stairs?)\b/i.test(
            lower
        ) ||
        /\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back)\s+(?:to\s+)?(?:where\s+(?:you|we)\s+started|the\s+stairs?\s+where\s+(?:you|we)\s+began)\b/i.test(
            lower
        );
    return (
        returnToStart ||
        hasBlueprintAscendIntent(text) ||
        hasBlueprintDescendIntent(text) ||
        hasBlueprintTownIntent(text)
    );
}

export function hasBlueprintDescendIntent(text: string): boolean {
    const lower = text.toLowerCase();
    const headsDownPassage =
        /\bhead(?:s|ed|ing)?\s+down\s+the\s+(?:north|south|east|west|northern|southern|eastern|western)\b/i.test(
            lower
        );
    if (headsDownPassage) return false;
    if (
        /\bhead(?:s|ed|ing)?\s+down\b/i.test(lower) &&
        /\b(?:south|west|east|north)(?:ern)?\s+along\b/i.test(lower)
    ) {
        return false;
    }
    if (
        /\bhead(?:s|ed|ing)?\s+down\b/i.test(lower) &&
        /\b(?:ravine|grove|rim|surface|cart\s+track|outdoor|twisted\s+trees?)\b/i.test(lower)
    ) {
        return false;
    }
    if (
        /\b(?:descend(?:s|ed|ing)?|climb(?:s|ed|ing)?\s+down|go(?:es|ne|ing)?\s+down|head(?:s|ed|ing)?\s+down|down\s+the\s+stairs?)\b/i.test(
            lower
        )
    ) {
        return true;
    }
    if (/\binto\s+the\s+(?:dungeon|depths|dark)\b/i.test(lower)) return true;
    if (
        /\binto\s+the\s+citadel\b/i.test(lower) &&
        /\b(?:go|head|walk|step|pass|enter)\w*\s+through\b/i.test(lower)
    ) {
        return false;
    }
    return /\b(?:descend|climb\s+down|go\s+down|head\s+down).*\binto\s+the\s+citadel\b/i.test(
        lower
    );
}
