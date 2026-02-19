/**
 * Email service for sending feedback emails
 * Supports multiple email providers (Resend, SendGrid, Mailgun, etc.)
 */

export interface EmailOptions {
    to: string;
    subject: string;
    text: string;
    html?: string;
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
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: this.fromEmail,
                to: options.to,
                subject: options.subject,
                text: options.text,
                html: options.html || options.text.replace(/\n/g, '<br>')
            })
        });

        if (!response.ok) {
            const errorMessage = await extractErrorMessage(response, 'Resend API');
            throw new Error(errorMessage);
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

        const response = await fetch(this.endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                to: options.to,
                subject: options.subject,
                text: options.text,
                html: options.html || options.text.replace(/\n/g, '<br>')
            })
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
    const fromEmail = (env.FEEDBACK_FROM_EMAIL as string | undefined) || 'feedback@example.com';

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

function escapeHtml(text: string): string {
    // Escape HTML special characters
    // Must escape & first to avoid double-escaping
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
