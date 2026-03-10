type MacroEntry = { date: Date | string; indicators: unknown };

export function formatMacroHistoryResponse(
    macroHistory: MacroEntry[],
    currentDate: Date | string
): { macroHistory: { date: string; indicators: unknown }[]; currentDate: string } {
    const formattedHistory = macroHistory.map(entry => ({
        date: entry.date instanceof Date ? entry.date.toISOString() : String(entry.date),
        indicators: entry.indicators
    }));
    const formattedDate =
        currentDate instanceof Date ? currentDate.toISOString() : String(currentDate);
    return { macroHistory: formattedHistory, currentDate: formattedDate };
}
