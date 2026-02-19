/**
 * HTTP utility functions for the WebSocket worker
 */

/**
 * Get standard CORS headers for JSON responses
 * @param allowedMethods - HTTP methods allowed for CORS (default: 'GET, PUT, DELETE, OPTIONS')
 * @returns Record of CORS headers
 */
export function getCorsHeaders(allowedMethods: string = 'GET, PUT, DELETE, OPTIONS'): Record<string, string> {
    return {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': allowedMethods,
        'Access-Control-Allow-Headers': 'Content-Type'
    };
}

/**
 * Create an error response with CORS headers
 * @param error - Error message or Error object
 * @param status - HTTP status code (default: 500)
 * @param corsHeaders - CORS headers to use
 * @returns Response with error details
 */
export function createErrorResponse(
    error: string | Error,
    status: number = 500,
    corsHeaders: Record<string, string> = getCorsHeaders()
): Response {
    const errorMessage = error instanceof Error ? error.message : error;
    return new Response(
        JSON.stringify({
            error: 'Error processing request',
            details: errorMessage
        }),
        {
            status,
            headers: corsHeaders
        }
    );
}
