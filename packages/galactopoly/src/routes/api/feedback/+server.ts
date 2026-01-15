/**
 * API endpoint for submitting feedback
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createEmailService, formatFeedbackEmail, getEnv } from 'multiplayer-framework/server';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ request, platform }) => {
  logger.info('[FeedbackAPI] Received feedback request');
  try {
    const body = await request.json() as {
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
      return json({ error: 'Invalid feedback type. Must be "bug" or "feature"' }, { status: 400 });
    }

    if (!body.gameName || !body.version) {
      return json({ error: 'Game name and version are required' }, { status: 400 });
    }

    if (body.type === 'bug' && !body.problem) {
      return json({ error: 'Problem description is required for bug reports' }, { status: 400 });
    }

    if (body.type === 'feature' && !body.featureDescription) {
      return json({ error: 'Feature description is required for feature requests' }, { status: 400 });
    }

    // Get email service
    // getEnv handles fallback to .dev.vars when platform.env is empty (vite dev mode)
    const env = await getEnv(platform?.env);
    const emailService = createEmailService(env);

    if (!emailService) {
      logger.warn('Email service not configured. Feedback not sent.');
      // Still return success so users don't see errors, but log the feedback
      logger.info('Feedback received (not sent via email):', body);
      return json({ success: true, message: 'Feedback received (email not configured)' });
    }

    // Get recipient email from environment
    const recipientEmail = env.FEEDBACK_EMAIL as string | undefined;
    if (!recipientEmail) {
      logger.warn('FEEDBACK_EMAIL not configured. Feedback not sent.');
      logger.info('Feedback received (not sent via email):', body);
      return json({ success: true, message: 'Feedback received (email not configured)' });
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
    });

    await emailService.sendEmail({
      to: recipientEmail,
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });

    logger.info(`Feedback email sent successfully: ${body.type} for ${body.gameName} v${body.version}`);

    return json({ success: true, message: 'Feedback submitted successfully' });
  } catch (error) {
    logger.error('Error submitting feedback:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Failed to submit feedback' },
      { status: 500 }
    );
  }
};
