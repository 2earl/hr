import { escHtml } from './brand';

/**
 * Email from hr.2earl.com, sent with Cloudflare Email Service (the `MAILER` binding) from
 * noreply@2earl.com, as login does. Plain text and simple HTML; no images, no tracking; only our
 * own addresses become links. Sending never throws and never logs an address: a failure is
 * logged by its code only. Tests route mail through the `MAIL_RELAY` service binding instead.
 */

export interface Mail {
  to: string;
  fromName: string;
  subject: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footer: string;
  /** The organization's verified HR contact: where the reader's reply goes. */
  replyTo?: string | null;
}

const FROM = 'noreply@2earl.com';
const OWN = /^https:\/\/(?:[a-z0-9-]+\.)*2earl\.com\//;

function text(mail: Mail): string {
  const action =
    mail.action && OWN.test(mail.action.url) ? `\n${mail.action.label}: ${mail.action.url}\n` : '';
  return `${mail.paragraphs.join('\n\n')}\n${action}\n—\n${mail.footer}\n`;
}

function html(mail: Mail): string {
  const p = mail.paragraphs
    .map((x) => `<p style="margin:0 0 14px;white-space:pre-line">${escHtml(x)}</p>`)
    .join('');
  const action =
    mail.action && OWN.test(mail.action.url)
      ? `<p style="margin:20px 0"><a href="${escHtml(mail.action.url)}" style="background:#f15a24;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;display:inline-block">${escHtml(mail.action.label)}</a></p><p style="font-size:12px;color:#5c5a60;word-break:break-all">${escHtml(mail.action.url)}</p>`
      : '';
  return `<!DOCTYPE html><html><body style="margin:0;background:#f7f7f8;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#1c1b1f">
<div style="height:4px;background:linear-gradient(90deg,#ed1c24,#f15a24,#f7931e,#fbb03b)"></div>
<div style="max-width:560px;margin:0 auto;padding:28px 20px"><div style="background:#fff;border:1px solid #e2e1e5;border-radius:12px;padding:24px">
${p}${action}</div><p style="font-size:12px;color:#5c5a60;margin-top:16px">${escHtml(mail.footer)}</p></div></body></html>`;
}

export async function sendMail(env: Env, mail: Mail): Promise<boolean> {
  if (!mail.to.includes('@')) return false;
  const message = {
    to: mail.to,
    from: { email: FROM, name: mail.fromName.slice(0, 80) },
    subject: mail.subject.replace(/[\r\n]+/g, ' ').slice(0, 200),
    text: text(mail),
    html: html(mail),
    ...(mail.replyTo && mail.replyTo.includes('@') ? { replyTo: mail.replyTo } : {}),
  };
  try {
    if (env.MAIL_RELAY) {
      const res = await env.MAIL_RELAY.fetch('https://mail.test/send', {
        method: 'POST',
        body: JSON.stringify(message),
      });
      return res.ok;
    }
    await env.MAILER.send(message);
    return true;
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    console.error('email failed', typeof code === 'string' ? code : 'unknown');
    return false;
  }
}
