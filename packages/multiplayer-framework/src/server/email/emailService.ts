/**
 * Email service for sending feedback emails
 * Supports multiple email providers (Resend, SendGrid, Mailgun, etc.)
 */

import { escapeHtml } from '../htmlUtils';

export interface EmailAttachment {
    filename: string;
    /** Raw base64 content (no data-URL prefix). */
    content: string;
    contentType?: string;
}

export interface EmailOptions {
    to: string;
    subject: string;
    text: string;
    html?: string;
    attachments?: EmailAttachment[];
}

export interface EmailService {
    sendEmail(options: EmailOptions): Promise<void>;
}

/**
 * Extract error message from a failed HTTP response
 */
async function extractErrorMessage(response: Response, serviceName: string): Promise<string> {
    let error = `HTTP ${response.status}`;
    try {
        const errorText = await response.text();
        if (errorText) {
            error = errorText;
        }
    } catch {
        // If we can't read the error body, use the status code
    }
    return `${serviceName} error: ${response.status} - ${error}`;
}

/**
 * Resend email service implementation
 */
class ResendEmailService implements EmailService {
    private apiKey: string;
    private fromEmail: string;

    constructor(apiKey: string, fromEmail: string) {
        this.apiKey = apiKey;
        this.fromEmail = fromEmail;
    }

    async sendEmail(options: EmailOptions): Promise<void> {
        const payload: Record<string, unknown> = {
            from: this.fromEmail,
            to: options.to,
            subject: options.subject,
            text: options.text,
            html: options.html || options.text.replace(/\n/g, '<br>')
        };

        if (options.attachments && options.attachments.length > 0) {
            payload.attachments = options.attachments.map((attachment) => ({
                filename: attachment.filename,
                content: attachment.content
            }));
        }

        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorMessage = await extractErrorMessage(response, 'Resend API');
            throw new Error(errorMessage);
        }

        try {
            const body = (await response.json()) as { id?: string };
            if (body.id) {
                // Helps correlate inbox delivery with Resend dashboard logs.
                console.info(`[Email] Resend accepted id=${body.id} to=${options.to}`);
            }
        } catch {
            // Response body optional; send already succeeded.
        }
    }
}

/**
 * Simple SMTP-like email service using a generic HTTP endpoint
 * This can be used with services like Mailgun, SendGrid, or custom endpoints
 */
class GenericEmailService implements EmailService {
    private endpoint: string;
    private apiKey?: string;

    constructor(endpoint: string, apiKey?: string) {
        this.endpoint = endpoint;
        this.apiKey = apiKey;
    }

    async sendEmail(options: EmailOptions): Promise<void> {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json'
        };

        if (this.apiKey) {
            headers['Authorization'] = `Bearer ${this.apiKey}`;
        }

        const body: Record<string, unknown> = {
            to: options.to,
            subject: options.subject,
            text: options.text,
            html: options.html || options.text.replace(/\n/g, '<br>')
        };

        if (options.attachments && options.attachments.length > 0) {
            body.attachments = options.attachments;
        }

        const response = await fetch(this.endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            const errorMessage = await extractErrorMessage(response, 'Email service');
            throw new Error(errorMessage);
        }
    }
}

/**
 * Create email service based on environment variables
 */
export function createEmailService(env: Record<string, unknown>): EmailService | null {
    // Check for Resend API key
    const resendApiKey = env.RESEND_API_KEY as string | undefined;
    // Prefer AUTH_FROM_EMAIL (magic-link / account platform); fall back to feedback sender.
    const fromRaw =
        (typeof env.AUTH_FROM_EMAIL === 'string' && env.AUTH_FROM_EMAIL.trim()) ||
        (typeof env.FEEDBACK_FROM_EMAIL === 'string' && env.FEEDBACK_FROM_EMAIL.trim()) ||
        '';
    const fromEmail = fromRaw || 'feedback@example.com';

    if (resendApiKey) {
        return new ResendEmailService(resendApiKey, fromEmail);
    }

    // Check for generic email endpoint
    const emailEndpoint = env.EMAIL_ENDPOINT as string | undefined;
    const emailApiKey = env.EMAIL_API_KEY as string | undefined;

    if (emailEndpoint) {
        return new GenericEmailService(emailEndpoint, emailApiKey);
    }

    // No email service configured
    return null;
}

/**
 * Format feedback data into email text
 */
export function formatFeedbackEmail(data: {
    type: 'bug' | 'feature';
    gameName: string;
    version: string;
    device?: string;
    browser?: string;
    problem?: string;
    stepsToReproduce?: string;
    featureDescription?: string;
    hasScreenshot?: boolean;
}): { subject: string; text: string; html: string } {
    const typeLabel = data.type === 'bug' ? 'Bug Report' : 'Feature Request';
    const subject = `[Feedback] ${typeLabel} - ${data.gameName} v${data.version}`;

    let text = `${typeLabel}\n\n`;
    text += `Game: ${data.gameName}\n`;
    text += `Version: ${data.version}\n`;

    if (data.device) {
        text += `Device: ${data.device}\n`;
    }
    if (data.browser) {
        text += `Browser: ${data.browser}\n`;
    }
    if (data.hasScreenshot) {
        text += `Screenshot: attached\n`;
    }
    text += '\n';

    if (data.type === 'bug') {
        if (data.problem) {
            text += `Problem:\n${data.problem}\n\n`;
        }
        if (data.stepsToReproduce) {
            text += `Steps to Reproduce:\n${data.stepsToReproduce}\n`;
        }
    } else {
        if (data.featureDescription) {
            text += `Feature Request:\n${data.featureDescription}\n`;
        }
    }

    // HTML version
    let html = `<h2>${typeLabel}</h2>`;
    html += `<p><strong>Game:</strong> ${escapeHtml(data.gameName)}<br>`;
    html += `<strong>Version:</strong> ${escapeHtml(data.version)}</p>`;

    if (data.device) {
        html += `<p><strong>Device:</strong> ${escapeHtml(data.device)}</p>`;
    }
    if (data.browser) {
        html += `<p><strong>Browser:</strong> ${escapeHtml(data.browser)}</p>`;
    }
    if (data.hasScreenshot) {
        html += `<p><strong>Screenshot:</strong> See attachment</p>`;
    }

    if (data.type === 'bug') {
        if (data.problem) {
            html += `<h3>Problem</h3><p>${escapeHtml(data.problem).replace(/\n/g, '<br>')}</p>`;
        }
        if (data.stepsToReproduce) {
            html += `<h3>Steps to Reproduce</h3><p>${escapeHtml(data.stepsToReproduce).replace(/\n/g, '<br>')}</p>`;
        }
    } else {
        if (data.featureDescription) {
            html += `<h3>Feature Request</h3><p>${escapeHtml(data.featureDescription).replace(/\n/g, '<br>')}</p>`;
        }
    }

    return { subject, text, html };
}
