/**
 * Shared feedback handler for all game packages
 * Returns a plain object { status, body } to avoid framework dependencies
 */

import { createEmailService, formatFeedbackEmail } from '../email/emailService';
import { getEnv } from '../envLoader';
import { logger } from '../../shared';

/**
 * Platform interface compatible with SvelteKit's App.Platform
 * but framework-agnostic
 */
export interface FeedbackPlatform {
    env?: Record<string, unknown>;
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

        // Get email service
        // getEnv handles fallback to .dev.vars when platform.env is empty (vite dev mode)
        const env = await getEnv(platform?.env);
        const emailService = createEmailService(env);

        if (!emailService) {
            logger.warn('Email service not configured. Feedback not sent.');
            // Still return success so users don't see errors, but log the feedback
            logger.info('Feedback received (not sent via email):', body);
            return {
                status: 200,
                body: { success: true, message: 'Feedback received (email not configured)' }
            };
        }

        // Get recipient email from environment
        const recipientEmail = env.FEEDBACK_EMAIL as string | undefined;
        if (!recipientEmail) {
            logger.warn('FEEDBACK_EMAIL not configured. Feedback not sent.');
            logger.info('Feedback received (not sent via email):', body);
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
            featureDescription: body.featureDescription
        });

        await emailService.sendEmail({
            to: recipientEmail,
            subject: emailContent.subject,
            text: emailContent.text,
            html: emailContent.html
        });

        logger.info(`Feedback email sent successfully: ${body.type} for ${body.gameName} v${body.version}`);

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
