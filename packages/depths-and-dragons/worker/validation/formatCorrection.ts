import type { BookkeepingValidationWarning } from '@dnd/game-core/bookkeeping/integrity/bookkeepingIntegrity';

export function formatBookkeepingCorrectionBlock(warnings: BookkeepingValidationWarning[]): string {
    if (warnings.length === 0) return '';
    return (
        '\n\nCORRECTION REQUIRED (fix your JSON; output only valid JSON):\n' +
        warnings.map(w => `- ${w.message}`).join('\n')
    );
}
