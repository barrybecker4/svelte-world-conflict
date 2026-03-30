/**
 * Parse JSON from a fetch Response. Returns null if the body is not valid JSON.
 */
export async function readResponseJsonLoose(response: Response): Promise<unknown | null> {
    try {
        return await response.json();
    } catch {
        return null;
    }
}
