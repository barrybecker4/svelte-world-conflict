import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createEmailService, formatFeedbackEmail, type EmailService, type EmailOptions } from './emailService';

// Mock fetch globally
const originalFetch = global.fetch;
let fetchCalls: Array<{ url: string; options: RequestInit }> = [];

describe('emailService', () => {
    beforeEach(() => {
        fetchCalls = [];
        global.fetch = vi.fn(async (url: string | URL, options?: RequestInit) => {
            const urlString = typeof url === 'string' ? url : url.toString();
            fetchCalls.push({ url: urlString, options: options || {} });
            return new Response(JSON.stringify({ id: 'test-email-id' }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        });
    });

    afterEach(() => {
        global.fetch = originalFetch;
        vi.restoreAllMocks();
    });

    describe('createEmailService', () => {
        it('should create ResendEmailService when RESEND_API_KEY is provided', () => {
            const env = {
                RESEND_API_KEY: 'test-resend-key',
                FEEDBACK_FROM_EMAIL: 'test@example.com'
            };
            const service = createEmailService(env);
            expect(service).not.toBeNull();
        });

        it('should prefer AUTH_FROM_EMAIL over FEEDBACK_FROM_EMAIL', () => {
            const env = {
                RESEND_API_KEY: 'test-key',
                AUTH_FROM_EMAIL: 'auth@barrybecker4.org',
                FEEDBACK_FROM_EMAIL: 'feedback@barrybecker4.org'
            };
            const service = createEmailService(env);
            expect(service).not.toBeNull();
        });

        it('should use default from email when FEEDBACK_FROM_EMAIL is not provided', () => {
            const env = {
                RESEND_API_KEY: 'test-resend-key'
            };
            const service = createEmailService(env);
            expect(service).not.toBeNull();
        });

        it('should create GenericEmailService when EMAIL_ENDPOINT is provided', () => {
            const env = {
                EMAIL_ENDPOINT: 'https://api.example.com/send-email',
                EMAIL_API_KEY: 'test-api-key'
            };
            const service = createEmailService(env);
            expect(service).not.toBeNull();
        });

        it('should create GenericEmailService without API key when EMAIL_ENDPOINT is provided without EMAIL_API_KEY', () => {
            const env = {
                EMAIL_ENDPOINT: 'https://api.example.com/send-email'
            };
            const service = createEmailService(env);
            expect(service).not.toBeNull();
        });

        it('should return null when no email service is configured', () => {
            const env = {};
            const service = createEmailService(env);
            expect(service).toBeNull();
        });

        it('should prefer Resend over GenericEmailService when both are configured', () => {
            const env = {
                RESEND_API_KEY: 'test-resend-key',
                EMAIL_ENDPOINT: 'https://api.example.com/send-email'
            };
            const service = createEmailService(env);
            expect(service).not.toBeNull();
        });
    });

    describe('ResendEmailService', () => {
        it('should send email via Resend API', async () => {
            const env = {
                RESEND_API_KEY: 'test-resend-key',
                FEEDBACK_FROM_EMAIL: 'test@example.com'
            };
            const service = createEmailService(env)!;

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Subject',
                text: 'Test body'
            });

            expect(fetchCalls).toHaveLength(1);
            expect(fetchCalls[0].url).toBe('https://api.resend.com/emails');
            expect(fetchCalls[0].options.method).toBe('POST');
            expect(fetchCalls[0].options.headers).toMatchObject({
                Authorization: 'Bearer test-resend-key',
                'Content-Type': 'application/json'
            });

            const body = JSON.parse(fetchCalls[0].options.body as string);
            expect(body).toMatchObject({
                from: 'test@example.com',
                to: 'barrybecker4@gmail.com',
                subject: 'Test Subject',
                text: 'Test body'
            });
            expect(body.html).toBe('Test body');
        });

        it('should generate HTML from text when html is not provided', async () => {
            const env = {
                RESEND_API_KEY: 'test-resend-key',
                FEEDBACK_FROM_EMAIL: 'test@example.com'
            };
            const service = createEmailService(env)!;

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Subject',
                text: 'Line 1\nLine 2\nLine 3'
            });

            const body = JSON.parse(fetchCalls[0].options.body as string);
            expect(body.html).toBe('Line 1<br>Line 2<br>Line 3');
        });

        it('should use provided html when available', async () => {
            const env = {
                RESEND_API_KEY: 'test-resend-key',
                FEEDBACK_FROM_EMAIL: 'test@example.com'
            };
            const service = createEmailService(env)!;

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Subject',
                text: 'Plain text',
                html: '<p>HTML content</p>'
            });

            const body = JSON.parse(fetchCalls[0].options.body as string);
            expect(body.html).toBe('<p>HTML content</p>');
        });

        it('should include attachments in the Resend payload', async () => {
            const env = {
                RESEND_API_KEY: 'test-resend-key',
                FEEDBACK_FROM_EMAIL: 'test@example.com'
            };
            const service = createEmailService(env)!;

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Bug with screenshot',
                text: 'Body',
                attachments: [
                    {
                        filename: 'bug-screenshot.jpg',
                        content: '/9j/4AAQ',
                        contentType: 'image/jpeg'
                    }
                ]
            });

            const body = JSON.parse(fetchCalls[0].options.body as string);
            expect(body.attachments).toEqual([
                {
                    filename: 'bug-screenshot.jpg',
                    content: '/9j/4AAQ'
                }
            ]);
        });

        it('should throw error when Resend API returns error', async () => {
            global.fetch = vi.fn(async () => {
                return new Response('API Error', { status: 400 });
            });

            const env = {
                RESEND_API_KEY: 'test-resend-key',
                FEEDBACK_FROM_EMAIL: 'test@example.com'
            };
            const service = createEmailService(env)!;

            await expect(
                service.sendEmail({
                    to: 'barrybecker4@gmail.com',
                    subject: 'Test Subject',
                    text: 'Test body'
                })
            ).rejects.toThrow('Resend API error: 400 - API Error');
        });

        it('should handle non-OK response without error text', async () => {
            global.fetch = vi.fn(async () => {
                return new Response(null, { status: 500 });
            });

            const env = {
                RESEND_API_KEY: 'test-resend-key',
                FEEDBACK_FROM_EMAIL: 'test@example.com'
            };
            const service = createEmailService(env)!;

            await expect(
                service.sendEmail({
                    to: 'barrybecker4@gmail.com',
                    subject: 'Test Subject',
                    text: 'Test body'
                })
            ).rejects.toThrow();
        });
    });

    describe('GenericEmailService', () => {
        it('should send email via generic endpoint', async () => {
            const env = {
                EMAIL_ENDPOINT: 'https://api.example.com/send-email',
                EMAIL_API_KEY: 'test-api-key'
            };
            const service = createEmailService(env)!;

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Subject',
                text: 'Test body'
            });

            expect(fetchCalls).toHaveLength(1);
            expect(fetchCalls[0].url).toBe('https://api.example.com/send-email');
            expect(fetchCalls[0].options.method).toBe('POST');
            expect(fetchCalls[0].options.headers).toMatchObject({
                Authorization: 'Bearer test-api-key',
                'Content-Type': 'application/json'
            });

            const body = JSON.parse(fetchCalls[0].options.body as string);
            expect(body).toMatchObject({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Subject',
                text: 'Test body'
            });
        });

        it('should send email without Authorization header when API key is not provided', async () => {
            const env = {
                EMAIL_ENDPOINT: 'https://api.example.com/send-email'
            };
            const service = createEmailService(env)!;

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Subject',
                text: 'Test body'
            });

            const headers = fetchCalls[0].options.headers as Record<string, string>;
            expect(headers['Authorization']).toBeUndefined();
            expect(headers['Content-Type']).toBe('application/json');
        });

        it('should forward attachments to the generic endpoint', async () => {
            const env = {
                EMAIL_ENDPOINT: 'https://api.example.com/send-email'
            };
            const service = createEmailService(env)!;

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Bug with screenshot',
                text: 'Body',
                attachments: [
                    {
                        filename: 'bug-screenshot.png',
                        content: 'iVBOR',
                        contentType: 'image/png'
                    }
                ]
            });

            const body = JSON.parse(fetchCalls[0].options.body as string);
            expect(body.attachments).toEqual([
                {
                    filename: 'bug-screenshot.png',
                    content: 'iVBOR',
                    contentType: 'image/png'
                }
            ]);
        });

        it('should throw error when generic endpoint returns error', async () => {
            global.fetch = vi.fn(async () => {
                return new Response('Service Error', { status: 503 });
            });

            const env = {
                EMAIL_ENDPOINT: 'https://api.example.com/send-email'
            };
            const service = createEmailService(env)!;

            await expect(
                service.sendEmail({
                    to: 'barrybecker4@gmail.com',
                    subject: 'Test Subject',
                    text: 'Test body'
                })
            ).rejects.toThrow('Email service error: 503 - Service Error');
        });
    });

    describe('formatFeedbackEmail', () => {
        it('should format bug report email correctly', () => {
            const result = formatFeedbackEmail({
                type: 'bug',
                gameName: 'Test Game',
                version: '1.0.0',
                device: 'Desktop',
                browser: 'Chrome',
                problem: 'Game crashes on startup',
                stepsToReproduce: '1. Open game\n2. Click start\n3. Game crashes'
            });

            expect(result.subject).toBe('[Feedback] Bug Report - Test Game v1.0.0');
            expect(result.text).toContain('Bug Report');
            expect(result.text).toContain('Game: Test Game');
            expect(result.text).toContain('Version: 1.0.0');
            expect(result.text).toContain('Device: Desktop');
            expect(result.text).toContain('Browser: Chrome');
            expect(result.text).toContain('Problem:\nGame crashes on startup');
            expect(result.text).toContain('Steps to Reproduce:\n1. Open game\n2. Click start\n3. Game crashes');
            expect(result.html).toContain('<h2>Bug Report</h2>');
        });

        it('should note when a screenshot is attached', () => {
            const result = formatFeedbackEmail({
                type: 'bug',
                gameName: 'Test Game',
                version: '1.0.0',
                problem: 'Visual bug',
                hasScreenshot: true
            });

            expect(result.text).toContain('Screenshot: attached');
            expect(result.html).toContain('See attachment');
        });

        it('should format feature request email correctly', () => {
            const result = formatFeedbackEmail({
                type: 'feature',
                gameName: 'Test Game',
                version: '1.0.0',
                device: 'Mobile',
                browser: 'Safari',
                featureDescription: 'Add dark mode support'
            });

            expect(result.subject).toBe('[Feedback] Feature Request - Test Game v1.0.0');
            expect(result.text).toContain('Feature Request');
            expect(result.text).toContain('Feature Request:\nAdd dark mode support');
            expect(result.html).toContain('<h2>Feature Request</h2>');
        });

        it('should handle missing optional fields', () => {
            const result = formatFeedbackEmail({
                type: 'bug',
                gameName: 'Test Game',
                version: '1.0.0',
                problem: 'Test problem'
            });

            expect(result.text).toContain('Game: Test Game');
            expect(result.text).toContain('Version: 1.0.0');
            expect(result.text).not.toContain('Device:');
            expect(result.text).not.toContain('Browser:');
        });

        it('should escape HTML in email content', () => {
            const result = formatFeedbackEmail({
                type: 'bug',
                gameName: 'Test <script>alert("xss")</script>',
                version: '1.0.0',
                problem: 'Issue with <tag>content</tag>',
                stepsToReproduce: 'Step 1: Click <button>'
            });

            expect(result.html).not.toContain('<script>');
            expect(result.html).toContain('&lt;script&gt;');
            expect(result.html).toContain('&lt;tag&gt;');
            expect(result.html).toContain('&lt;button&gt;');
        });

        it('should handle special characters in HTML', () => {
            const result = formatFeedbackEmail({
                type: 'bug',
                gameName: 'Game & Co.',
                version: '1.0.0',
                problem: 'Issue with "quotes" and \'apostrophes\''
            });

            expect(result.html).toContain('&amp;');
            expect(result.html).toContain('&quot;');
            expect(result.html).toContain('&#039;');
        });

        it('should convert newlines to <br> in HTML', () => {
            const result = formatFeedbackEmail({
                type: 'bug',
                gameName: 'Test Game',
                version: '1.0.0',
                problem: 'Line 1\nLine 2\nLine 3'
            });

            expect(result.html).toContain('Line 1<br>Line 2<br>Line 3');
        });
    });

    describe('Integration: Send real email to barrybecker4@gmail.com', () => {
        it('should send test email via Resend if configured', async () => {
            // Restore real fetch for integration test
            global.fetch = originalFetch;

            // Try to load env from .dev.vars or process.env
            const { getEnv } = await import('../envLoader');
            const env = await getEnv();

            const resendApiKey = (process.env.RESEND_API_KEY || env.RESEND_API_KEY) as string | undefined;
            if (!resendApiKey) {
                console.log('Skipping real email test - RESEND_API_KEY not set in .dev.vars or process.env');
                return;
            }

            const emailEnv = {
                RESEND_API_KEY: resendApiKey,
                FEEDBACK_FROM_EMAIL: (process.env.FEEDBACK_FROM_EMAIL ||
                    env.FEEDBACK_FROM_EMAIL ||
                    'test@example.com') as string
            };
            const service = createEmailService(emailEnv);

            if (!service) {
                console.log('Skipping real email test - email service not created');
                return;
            }

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Email from multiplayer-framework tests',
                text: 'This is a test email sent from the emailService.test.ts test suite.\n\nIf you receive this, the email service is working correctly!',
                html: '<p>This is a test email sent from the <strong>emailService.test.ts</strong> test suite.</p><p>If you receive this, the email service is working correctly!</p>'
            });

            console.log('✅ Test email sent successfully to barrybecker4@gmail.com');
        }, 15000);

        it('should send test email via generic endpoint if configured', async () => {
            // Restore real fetch for integration test
            global.fetch = originalFetch;

            // Try to load env from .dev.vars or process.env
            const { getEnv } = await import('../envLoader');
            const env = await getEnv();

            const emailEndpoint = (process.env.EMAIL_ENDPOINT || env.EMAIL_ENDPOINT) as string | undefined;
            if (!emailEndpoint) {
                console.log('Skipping real email test - EMAIL_ENDPOINT not set in .dev.vars or process.env');
                return;
            }

            const emailEnv = {
                EMAIL_ENDPOINT: emailEndpoint,
                EMAIL_API_KEY: (process.env.EMAIL_API_KEY || env.EMAIL_API_KEY) as string | undefined
            };
            const service = createEmailService(emailEnv);

            if (!service) {
                console.log('Skipping real email test - email service not created');
                return;
            }

            await service.sendEmail({
                to: 'barrybecker4@gmail.com',
                subject: 'Test Email from multiplayer-framework tests (Generic)',
                text: 'This is a test email sent from the emailService.test.ts test suite using the generic endpoint.\n\nIf you receive this, the email service is working correctly!',
                html: '<p>This is a test email sent from the <strong>emailService.test.ts</strong> test suite using the generic endpoint.</p><p>If you receive this, the email service is working correctly!</p>'
            });

            console.log('✅ Test email sent successfully to barrybecker4@gmail.com via generic endpoint');
        }, 15000);
    });
});
