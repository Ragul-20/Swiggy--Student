import { logSecurityEvent } from './security.ts';

export function isResendConfigured(): boolean {
  const key = process.env.RESEND_API_KEY?.trim();
  return Boolean(key && !key.includes('YOUR_') && key.startsWith('re_'));
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; error?: string }> {
  if (!isResendConfigured()) {
    return { sent: false, error: 'RESEND_API_KEY not configured' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM?.trim() || 'Swiggy Student <onboarding@resend.dev>',
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      const msg = `Resend API HTTP ${res.status}`;
      logSecurityEvent('warn', 'email.resend_delivery_failed', { status: res.status });
      return { sent: false, error: msg };
    }
    return { sent: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Resend dispatch error';
    logSecurityEvent('warn', 'email.resend_exception', { message: msg });
    return { sent: false, error: msg };
  }
}
