export type ClientErrorSeverity = 'background' | 'user' | 'fatal';

export type ClientErrorReporter = {
    onBackgroundWarning: (message: string) => void;
    onUserError: (message: string) => void;
    onFatalError: (message: string) => void;
};

export function formatClientError(error: unknown): string {
    return error instanceof Error ? error.message : 'An unexpected error occurred';
}

export function reportClientError(reporter: ClientErrorReporter, error: unknown, severity: ClientErrorSeverity): void {
    const message = formatClientError(error);
    if (severity === 'background') {
        console.warn('[DndGame]', message);
        reporter.onBackgroundWarning(message);
        return;
    }
    if (severity === 'user') {
        reporter.onUserError(message);
        return;
    }
    reporter.onFatalError(message);
}
