/**
 * Shared feedback handler for all game packages
 * Returns a plain object { status, body } to avoid framework dependencies
 */

import {
    createEmailService,
    formatFeedbackEmail,
    type EmailAttachment
} from '../email/emailService';
import { getEnv } from '../envLoader';
import { logger } from '../../shared';

/**
 * Platform interface compatible with SvelteKit's App.Platform
 * but framework-agnostic
 */
export interface FeedbackPlatform {
    env?: Record<string, unknown>;
}

/** ~1.5MB data URL ceiling (matches client capture limit). */
export const MAX_SCREENSHOT_DATA_URL_LENGTH = 1_500_000;

const SCREENSHOT_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/;

/**
 * Parse an optional screenshot data URL into an email attachment.
 * Invalid or oversized values return null (best-effort; do not fail the report).
 */
export function parseScreenshotAttachment(screenshot: unknown): EmailAttachment | null {
    if (typeof screenshot !== 'string' || !screenshot) {
        return null;
    }

    if (screenshot.length > MAX_SCREENSHOT_DATA_URL_LENGTH) {
        return null;
    }

    const match = screenshot.match(SCREENSHOT_DATA_URL_RE);
    if (!match) {
        return null;
    }

    const mimeSubtype = match[1];
    const base64 = match[2].replace(/\s+/g, '');
    if (!base64) {
        return null;
    }

    const ext = mimeSubtype === 'jpeg' ? 'jpg' : mimeSubtype;
    return {
        filename: `bug-screenshot.${ext}`,
        content: base64,
        contentType: `image/${mimeSubtype}`
    };
}

function logFeedbackWithoutEmail(body: Record<string, unknown>): void {
    const { screenshot, ...rest } = body;
    logger.info('Feedback received (not sent via email):', {
        ...rest,
        screenshot: typeof screenshot === 'string' && screenshot.length > 0 ? 'present' : 'absent'
    });
}

/**
 * Handle feedback submission request
 * @param request - Standard Web API Request
 * @param platform - Platform object with env (compatible with SvelteKit App.Platform)
 * @returns Promise with status and body object
 */
export async function handleFeedback(
    request: Request,
    platform: FeedbackPlatform | undefined
): Promise<{ status: number; body: any }> {
    logger.info('[FeedbackAPI] Received feedback request');

    try {
        const body = (await request.json()) as {
            type?: 'bug' | 'feature';
            gameName?: string;
            version?: string;
            device?: string;
            browser?: string;
            problem?: string;
            stepsToReproduce?: string;
            featureDescription?: string;
            screenshot?: string;
        };

        // Validate required fields
        if (!body.type || (body.type !== 'bug' && body.type !== 'feature')) {
            return {
                status: 400,
                body: { error: 'Invalid feedback type. Must be "bug" or "feature"' }
            };
        }

        if (!body.gameName || !body.version) {
            return {
                status: 400,
                body: { error: 'Game name and version are required' }
            };
        }

        if (body.type === 'bug' && !body.problem) {
            return {
                status: 400,
                body: { error: 'Problem description is required for bug reports' }
            };
        }

        if (body.type === 'feature' && !body.featureDescription) {
            return {
                status: 400,
                body: { error: 'Feature description is required for feature requests' }
            };
        }

        const screenshotAttachment =
            body.type === 'bug' ? parseScreenshotAttachment(body.screenshot) : null;

        // Get email service
        // getEnv handles fallback to .dev.vars when platform.env is empty (vite dev mode)
        const env = await getEnv(platform?.env);
        const emailService = createEmailService(env);

        if (!emailService) {
            logger.warn('Email service not configured. Feedback not sent.');
            logFeedbackWithoutEmail(body as Record<string, unknown>);
            return {
                status: 200,
                body: { success: true, message: 'Feedback received (email not configured)' }
            };
        }

        // Get recipient email from environment
        const recipientEmail = env.FEEDBACK_EMAIL as string | undefined;
        if (!recipientEmail) {
            logger.warn('FEEDBACK_EMAIL not configured. Feedback not sent.');
            logFeedbackWithoutEmail(body as Record<string, unknown>);
            return {
                status: 200,
                body: { success: true, message: 'Feedback received (email not configured)' }
            };
        }

        // Format and send email
        const emailContent = formatFeedbackEmail({
            type: body.type,
            gameName: body.gameName,
            version: body.version,
            device: body.device,
            browser: body.browser,
            problem: body.problem,
            stepsToReproduce: body.stepsToReproduce,
            featureDescription: body.featureDescription,
            hasScreenshot: screenshotAttachment !== null
        });

        await emailService.sendEmail({
            to: recipientEmail,
            subject: emailContent.subject,
            text: emailContent.text,
            html: emailContent.html,
            ...(screenshotAttachment ? { attachments: [screenshotAttachment] } : {})
        });

        logger.info(
            `Feedback email sent successfully: ${body.type} for ${body.gameName} v${body.version}` +
                (screenshotAttachment ? ' (with screenshot)' : '')
        );

        return {
            status: 200,
            body: { success: true, message: 'Feedback submitted successfully' }
        };
    } catch (error) {
        logger.error('Error submitting feedback:', error);
        return {
            status: 500,
            body: { error: error instanceof Error ? error.message : 'Failed to submit feedback' }
        };
    }
}
