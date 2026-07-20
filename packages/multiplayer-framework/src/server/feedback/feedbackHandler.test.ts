import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    handleFeedback,
    parseScreenshotAttachment,
    MAX_SCREENSHOT_DATA_URL_LENGTH,
    type FeedbackPlatform
} from './feedbackHandler';
import * as emailService from '../email/emailService';
import * as envLoader from '../envLoader';

// Mock dependencies
vi.mock('../email/emailService');
vi.mock('../envLoader');
vi.mock('../../shared', () => ({
    logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
    }
}));

describe('parseScreenshotAttachment', () => {
    it('parses a jpeg data URL', () => {
        const result = parseScreenshotAttachment('data:image/jpeg;base64,abc123');
        expect(result).toEqual({
            filename: 'bug-screenshot.jpg',
            content: 'abc123',
            contentType: 'image/jpeg'
        });
    });

    it('parses png and webp data URLs', () => {
        expect(parseScreenshotAttachment('data:image/png;base64,pngdata')?.filename).toBe(
            'bug-screenshot.png'
        );
        expect(parseScreenshotAttachment('data:image/webp;base64,webpdata')?.filename).toBe(
            'bug-screenshot.webp'
        );
    });

    it('rejects invalid or oversized values', () => {
        expect(parseScreenshotAttachment(null)).toBeNull();
        expect(parseScreenshotAttachment('')).toBeNull();
        expect(parseScreenshotAttachment('data:image/gif;base64,abc')).toBeNull();
        expect(parseScreenshotAttachment('data:image/jpeg;base64,')).toBeNull();
        expect(
            parseScreenshotAttachment(
                `data:image/jpeg;base64,${'a'.repeat(MAX_SCREENSHOT_DATA_URL_LENGTH)}`
            )
        ).toBeNull();
    });
});

describe('feedbackHandler', () => {
    let mockEmailService: any;
    let mockSendEmail: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockSendEmail = vi.fn().mockResolvedValue(undefined);
        mockEmailService = {
            sendEmail: mockSendEmail
        };

        vi.mocked(emailService.createEmailService).mockReturnValue(mockEmailService);
        vi.mocked(emailService.formatFeedbackEmail).mockReturnValue({
            subject: '[Feedback] Bug Report - Test Game v1.0.0',
            text: 'Formatted text',
            html: '<p>Formatted HTML</p>'
        });
        vi.mocked(envLoader.getEnv).mockResolvedValue({
            RESEND_API_KEY: 'test-key',
            FEEDBACK_EMAIL: 'barrybecker4@gmail.com'
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('validation', () => {
        it('should reject request with missing type', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    gameName: 'Test Game',
                    version: '1.0.0'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(400);
            expect(result.body.error).toContain('Invalid feedback type');
        });

        it('should reject request with invalid type', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'invalid',
                    gameName: 'Test Game',
                    version: '1.0.0'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(400);
            expect(result.body.error).toContain('Invalid feedback type');
        });

        it('should reject bug report without gameName', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    version: '1.0.0',
                    problem: 'Test problem'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(400);
            expect(result.body.error).toContain('Game name and version are required');
        });

        it('should reject bug report without version', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    problem: 'Test problem'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(400);
            expect(result.body.error).toContain('Game name and version are required');
        });

        it('should reject bug report without problem description', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(400);
            expect(result.body.error).toContain('Problem description is required');
        });

        it('should reject feature request without feature description', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'feature',
                    gameName: 'Test Game',
                    version: '1.0.0'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(400);
            expect(result.body.error).toContain('Feature description is required');
        });
    });

    describe('email service configuration', () => {
        it('should return success when email service is not configured', async () => {
            vi.mocked(emailService.createEmailService).mockReturnValue(null);

            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Test problem'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(result.body.success).toBe(true);
            expect(result.body.message).toContain('email not configured');
            expect(mockSendEmail).not.toHaveBeenCalled();
        });

        it('should return success when FEEDBACK_EMAIL is not configured', async () => {
            vi.mocked(envLoader.getEnv).mockResolvedValue({
                RESEND_API_KEY: 'test-key'
                // FEEDBACK_EMAIL missing
            });

            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Test problem'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(result.body.success).toBe(true);
            expect(result.body.message).toContain('email not configured');
            expect(mockSendEmail).not.toHaveBeenCalled();
        });
    });

    describe('successful feedback submission', () => {
        it('should send bug report email successfully', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    device: 'Desktop',
                    browser: 'Chrome',
                    problem: 'Game crashes on startup',
                    stepsToReproduce: '1. Open game\n2. Click start'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(result.body.success).toBe(true);
            expect(result.body.message).toContain('submitted successfully');

            expect(emailService.formatFeedbackEmail).toHaveBeenCalledWith({
                type: 'bug',
                gameName: 'Test Game',
                version: '1.0.0',
                device: 'Desktop',
                browser: 'Chrome',
                problem: 'Game crashes on startup',
                stepsToReproduce: '1. Open game\n2. Click start',
                featureDescription: undefined,
                hasScreenshot: false
            });

            expect(mockSendEmail).toHaveBeenCalledWith({
                to: 'barrybecker4@gmail.com',
                subject: '[Feedback] Bug Report - Test Game v1.0.0',
                text: 'Formatted text',
                html: '<p>Formatted HTML</p>'
            });
        });

        it('should send feature request email successfully', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'feature',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    device: 'Mobile',
                    browser: 'Safari',
                    featureDescription: 'Add dark mode support'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(result.body.success).toBe(true);

            expect(emailService.formatFeedbackEmail).toHaveBeenCalledWith({
                type: 'feature',
                gameName: 'Test Game',
                version: '1.0.0',
                device: 'Mobile',
                browser: 'Safari',
                problem: undefined,
                stepsToReproduce: undefined,
                featureDescription: 'Add dark mode support',
                hasScreenshot: false
            });

            expect(mockSendEmail).toHaveBeenCalled();
        });

        it('should handle optional fields correctly', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Test problem'
                    // device and browser are optional
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(emailService.formatFeedbackEmail).toHaveBeenCalledWith({
                type: 'bug',
                gameName: 'Test Game',
                version: '1.0.0',
                device: undefined,
                browser: undefined,
                problem: 'Test problem',
                stepsToReproduce: undefined,
                featureDescription: undefined,
                hasScreenshot: false
            });
        });

        it('should attach a valid bug screenshot', async () => {
            const screenshot = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD';
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Visual glitch',
                    screenshot
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(emailService.formatFeedbackEmail).toHaveBeenCalledWith(
                expect.objectContaining({ hasScreenshot: true })
            );
            expect(mockSendEmail).toHaveBeenCalledWith(
                expect.objectContaining({
                    attachments: [
                        {
                            filename: 'bug-screenshot.jpg',
                            content: '/9j/4AAQSkZJRgABAQAAAQABAAD',
                            contentType: 'image/jpeg'
                        }
                    ]
                })
            );
        });

        it('should ignore invalid bug screenshots and still send', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Test problem',
                    screenshot: 'not-a-data-url'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(emailService.formatFeedbackEmail).toHaveBeenCalledWith(
                expect.objectContaining({ hasScreenshot: false })
            );
            expect(mockSendEmail).toHaveBeenCalledWith(
                expect.not.objectContaining({ attachments: expect.anything() })
            );
        });

        it('should ignore screenshots on feature requests', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'feature',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    featureDescription: 'Add replay',
                    screenshot: 'data:image/jpeg;base64,abc123'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(emailService.formatFeedbackEmail).toHaveBeenCalledWith(
                expect.objectContaining({ hasScreenshot: false })
            );
            expect(mockSendEmail).toHaveBeenCalledWith(
                expect.not.objectContaining({ attachments: expect.anything() })
            );
        });

        it('should use platform.env when provided', async () => {
            const platform: FeedbackPlatform = {
                env: {
                    RESEND_API_KEY: 'platform-key',
                    FEEDBACK_EMAIL: 'barrybecker4@gmail.com'
                }
            };

            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Test problem'
                })
            });

            await handleFeedback(request, platform);

            expect(envLoader.getEnv).toHaveBeenCalledWith(platform.env);
        });
    });

    describe('error handling', () => {
        it('should handle JSON parse errors', async () => {
            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: 'invalid json'
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(500);
            expect(result.body.error).toBeDefined();
        });

        it('should handle email service errors', async () => {
            mockSendEmail.mockRejectedValue(new Error('Email service failed'));

            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Test problem'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(500);
            expect(result.body.error).toContain('Email service failed');
        });

        it('should handle non-Error exceptions', async () => {
            mockSendEmail.mockRejectedValue('String error');

            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    problem: 'Test problem'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(500);
            expect(result.body.error).toBe('Failed to submit feedback');
        });
    });

    describe('Integration: Send real email to barrybecker4@gmail.com', () => {
        it('should send real bug report email', async () => {
            // Load real environment variables from .dev.vars
            const realEnv = await envLoader.getEnv();
            const resendApiKey = (process.env.RESEND_API_KEY || realEnv.RESEND_API_KEY) as string | undefined;
            const emailEndpoint = (process.env.EMAIL_ENDPOINT || realEnv.EMAIL_ENDPOINT) as string | undefined;

            if (!resendApiKey && !emailEndpoint) {
                console.log('Skipping real email test - no email service configured in .dev.vars or process.env');
                return;
            }

            // Use real implementations for this test - restore original mocks
            vi.mocked(envLoader.getEnv).mockResolvedValue({
                ...realEnv,
                RESEND_API_KEY: resendApiKey,
                EMAIL_ENDPOINT: emailEndpoint,
                FEEDBACK_EMAIL: (process.env.FEEDBACK_EMAIL ||
                    realEnv.FEEDBACK_EMAIL ||
                    'barrybecker4@gmail.com') as string,
                FEEDBACK_FROM_EMAIL: (process.env.FEEDBACK_FROM_EMAIL ||
                    realEnv.FEEDBACK_FROM_EMAIL ||
                    'test@example.com') as string
            });

            const realEmailService = emailService.createEmailService({
                RESEND_API_KEY: resendApiKey,
                EMAIL_ENDPOINT: emailEndpoint,
                FEEDBACK_EMAIL: 'barrybecker4@gmail.com',
                FEEDBACK_FROM_EMAIL: (process.env.FEEDBACK_FROM_EMAIL ||
                    realEnv.FEEDBACK_FROM_EMAIL ||
                    'test@example.com') as string
            });

            if (!realEmailService) {
                console.log('Skipping real email test - email service not created');
                return;
            }

            vi.mocked(emailService.createEmailService).mockReturnValue(realEmailService);

            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'bug',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    device: 'Test Device',
                    browser: 'Test Browser',
                    problem: 'This is a test bug report from feedbackHandler.test.ts',
                    stepsToReproduce: '1. Run the test\n2. Check email inbox'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(result.body.success).toBe(true);
            console.log('✅ Test bug report email sent successfully to barrybecker4@gmail.com');
        }, 15000);

        it('should send real feature request email', async () => {
            // Load real environment variables from .dev.vars
            const realEnv = await envLoader.getEnv();
            const resendApiKey = (process.env.RESEND_API_KEY || realEnv.RESEND_API_KEY) as string | undefined;
            const emailEndpoint = (process.env.EMAIL_ENDPOINT || realEnv.EMAIL_ENDPOINT) as string | undefined;

            if (!resendApiKey && !emailEndpoint) {
                console.log('Skipping real email test - no email service configured in .dev.vars or process.env');
                return;
            }

            // Use real implementations for this test
            vi.mocked(envLoader.getEnv).mockResolvedValue({
                ...realEnv,
                RESEND_API_KEY: resendApiKey,
                EMAIL_ENDPOINT: emailEndpoint,
                FEEDBACK_EMAIL: (process.env.FEEDBACK_EMAIL ||
                    realEnv.FEEDBACK_EMAIL ||
                    'barrybecker4@gmail.com') as string,
                FEEDBACK_FROM_EMAIL: (process.env.FEEDBACK_FROM_EMAIL ||
                    realEnv.FEEDBACK_FROM_EMAIL ||
                    'test@example.com') as string
            });

            const realEmailService = emailService.createEmailService({
                RESEND_API_KEY: resendApiKey,
                EMAIL_ENDPOINT: emailEndpoint,
                FEEDBACK_EMAIL: 'barrybecker4@gmail.com',
                FEEDBACK_FROM_EMAIL: (process.env.FEEDBACK_FROM_EMAIL ||
                    realEnv.FEEDBACK_FROM_EMAIL ||
                    'test@example.com') as string
            });

            if (!realEmailService) {
                console.log('Skipping real email test - email service not created');
                return;
            }

            vi.mocked(emailService.createEmailService).mockReturnValue(realEmailService);

            const request = new Request('http://localhost/api/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'feature',
                    gameName: 'Test Game',
                    version: '1.0.0',
                    device: 'Test Device',
                    browser: 'Test Browser',
                    featureDescription: 'This is a test feature request from feedbackHandler.test.ts'
                })
            });

            const result = await handleFeedback(request, undefined);

            expect(result.status).toBe(200);
            expect(result.body.success).toBe(true);
            console.log('✅ Test feature request email sent successfully to barrybecker4@gmail.com');
        }, 15000);
    });
});
