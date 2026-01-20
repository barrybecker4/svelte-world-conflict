import { describe, it, expect } from 'vitest';
import { getCorsHeaders, createErrorResponse } from './http-utils';

describe('http-utils', () => {
    describe('getCorsHeaders', () => {
        it('should return default CORS headers with default methods', () => {
            const headers = getCorsHeaders();

            expect(headers['Content-Type']).toBe('application/json');
            expect(headers['Access-Control-Allow-Origin']).toBe('*');
            expect(headers['Access-Control-Allow-Methods']).toBe('GET, PUT, DELETE, OPTIONS');
            expect(headers['Access-Control-Allow-Headers']).toBe('Content-Type');
        });

        it('should return CORS headers with custom methods', () => {
            const headers = getCorsHeaders('GET, POST, OPTIONS');

            expect(headers['Content-Type']).toBe('application/json');
            expect(headers['Access-Control-Allow-Origin']).toBe('*');
            expect(headers['Access-Control-Allow-Methods']).toBe('GET, POST, OPTIONS');
            expect(headers['Access-Control-Allow-Headers']).toBe('Content-Type');
        });

        it('should include all required CORS headers', () => {
            const headers = getCorsHeaders('GET, POST');

            expect(headers).toHaveProperty('Content-Type');
            expect(headers).toHaveProperty('Access-Control-Allow-Origin');
            expect(headers).toHaveProperty('Access-Control-Allow-Methods');
            expect(headers).toHaveProperty('Access-Control-Allow-Headers');
        });
    });

    describe('createErrorResponse', () => {
        it('should create error response with Error object', () => {
            const error = new Error('Test error message');
            const response = createErrorResponse(error);

            expect(response.status).toBe(500);
            expect(response.headers.get('Content-Type')).toBe('application/json');
        });

        it('should create error response with string error', () => {
            const error = 'String error message';
            const response = createErrorResponse(error);

            expect(response.status).toBe(500);
        });

        it('should use custom status code', () => {
            const error = new Error('Not found');
            const response = createErrorResponse(error, 404);

            expect(response.status).toBe(404);
        });

        it('should use custom CORS headers', () => {
            const error = new Error('Test error');
            const customHeaders = {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET, POST',
                'Access-Control-Allow-Headers': 'Content-Type'
            };
            const response = createErrorResponse(error, 500, customHeaders);

            expect(response.headers.get('Access-Control-Allow-Methods')).toBe('GET, POST');
        });

        it('should include error details in response body', async () => {
            const error = new Error('Detailed error message');
            const response = createErrorResponse(error);
            const data = await response.json();

            expect(data.error).toBe('Error processing request');
            expect(data.details).toBe('Detailed error message');
        });

        it('should include string error in details', async () => {
            const error = 'String error';
            const response = createErrorResponse(error);
            const data = await response.json();

            expect(data.details).toBe('String error');
        });

        it('should use default status when not provided', () => {
            const error = new Error('Test');
            const response = createErrorResponse(error);

            expect(response.status).toBe(500);
        });

        it('should use default headers when not provided', () => {
            const error = new Error('Test');
            const response = createErrorResponse(error);

            expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
            expect(response.headers.get('Content-Type')).toBe('application/json');
        });
    });
});
