import { getCorsHeaders, createErrorResponse } from './http-utils';

/**
 * Request body for PUT operations
 */
interface PutRequestBody {
  gameRecord?: any;
  expectedLastUpdateAt?: number;
}

/**
 * Strongly-consistent storage for a game's GameRecord (or any authoritative game state blob).
 *
 * Why this exists:
 * - Cloudflare KV is eventually consistent, which can cause stale reads to overwrite fresh writes.
 * - Durable Object storage is strongly consistent for a given gameId (DO instance).
 *
 * Endpoints:
 * - GET /state?gameId=...  -> returns { gameRecord }
 * - PUT /state?gameId=...  -> body: { gameRecord, expectedLastUpdateAt? }
 * - DELETE /state?gameId=... -> deletes stored record
 */
export class GameStateStore {
  private readonly corsHeaders: Record<string, string>;

  constructor(
    private storage: DurableObjectStorage,
    private storageKey: string
  ) {
    this.corsHeaders = getCorsHeaders('GET, PUT, DELETE, OPTIONS');
  }

  /**
   * Handle HTTP request for game state operations
   */
  async handleRequest(request: Request): Promise<Response> {
    // Preflight handled in worker, but safe to keep here too
    if (request.method === 'OPTIONS') {
      return this.handleOptions();
    }

    try {
      if (request.method === 'GET') {
        return await this.handleGet();
      }

      if (request.method === 'DELETE') {
        return await this.handleDelete();
      }

      if (request.method === 'PUT') {
        const body = await request.json() as PutRequestBody;
        return await this.handlePut(body);
      }

      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: this.corsHeaders
      });
    } catch (error) {
      console.error('[DO] /state error:', error instanceof Error ? error.message : String(error));
      return createErrorResponse(error as Error, 500, this.corsHeaders);
    }
  }

  /**
   * Handle GET request - retrieve game record
   */
  private async handleGet(): Promise<Response> {
    const gameRecord = await this.storage.get<unknown>(this.storageKey);
    if (!gameRecord) {
      return new Response(JSON.stringify({ error: 'Game record not found' }), {
        status: 404,
        headers: this.corsHeaders
      });
    }

    return new Response(JSON.stringify({ gameRecord }), {
      status: 200,
      headers: this.corsHeaders
    });
  }

  /**
   * Handle PUT request - store or update game record with optimistic locking
   */
  private async handlePut(body: PutRequestBody): Promise<Response> {
    if (!body?.gameRecord || typeof body.gameRecord !== 'object') {
      return new Response(JSON.stringify({ error: 'Missing gameRecord' }), {
        status: 400,
        headers: this.corsHeaders
      });
    }

    const existing = await this.storage.get<any>(this.storageKey);
    const expected = body.expectedLastUpdateAt;

    if (expected !== undefined && existing?.lastUpdateAt !== undefined) {
      // Same optimistic-lock semantics as the app uses: reject if stored version is newer.
      if (existing.lastUpdateAt > expected) {
        return new Response(
          JSON.stringify({
            error: 'Version conflict',
            expectedLastUpdateAt: expected,
            actualLastUpdateAt: existing.lastUpdateAt
          }),
          {
            status: 409,
            headers: this.corsHeaders
          }
        );
      }
    }

    // lastUpdateAt handling:
    // - If this is the first time we store the record, preserve an existing lastUpdateAt (migration from KV)
    // - If the record already exists, bump lastUpdateAt to "now" for monotonic updates
    const now = Date.now();
    const isFirstWrite = !existing;
    const preserved = typeof body.gameRecord.lastUpdateAt === 'number' ? body.gameRecord.lastUpdateAt : undefined;
    const lastUpdateAt = isFirstWrite && preserved ? preserved : now;
    body.gameRecord.lastUpdateAt = lastUpdateAt;

    await this.storage.put(this.storageKey, body.gameRecord);

    return new Response(JSON.stringify({ success: true, lastUpdateAt }), {
      status: 200,
      headers: this.corsHeaders
    });
  }

  /**
   * Handle DELETE request - remove game record
   */
  private async handleDelete(): Promise<Response> {
    await this.storage.delete(this.storageKey);
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: this.corsHeaders
    });
  }

  /**
   * Handle OPTIONS request - CORS preflight
   */
  private handleOptions(): Response {
    return new Response(null, { status: 200, headers: this.corsHeaders });
  }
}
